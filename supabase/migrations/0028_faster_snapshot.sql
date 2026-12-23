-- Speed: the company snapshot (what every open player and admin screen keeps refreshing).
-- 1) players and their plays are built in one pass instead of one function call per play (same JSON as before)
-- 2) tenant_snapshot_since: the screen sends the revision it already has; when nothing changed it gets a few bytes back
-- 3) indexes for foreign keys, and sign-in checks evaluated once per query instead of once per row
-- 4) the race switch is for signed-in hosts only (it already checked the role; now visitors can't call it at all)
-- Safe to run more than once. Run after 0027.

-- Everyone in a company. Admins see everything; a player sees their own card in full (p_me) and others masked,
-- without the answers they picked. Mirrors private.player_json / private.run_json.
create or replace function private.players_json(p_tid text, p_admin boolean, p_me text, p_last_initial boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  with plays as (
    select r.player_id,
      jsonb_object_agg(r.run_key,
        jsonb_strip_nulls(jsonb_build_object(
          'gid', r.gid, 'kind', r.kind, 'attempt', r.attempt, 'startedAt', r.started_at, 'qAt', r.q_at, 'finishedAt', r.finished_at,
          'status', r.status, 'score', r.score, 'correct', r.correct, 'total', r.total, 'blur', r.blur, 'passed', r.passed))
        || jsonb_build_object('ans', case when p_admin then r.ans else coalesce((
             select jsonb_agg(a.e || '{"c": null, "rc": null}'::jsonb order by a.i)
             from jsonb_array_elements(r.ans) with ordinality as a(e, i)), '[]'::jsonb) end)) as runs
    from public.runs r
    where r.tenant_id = p_tid and r.player_id is distinct from p_me
    group by r.player_id
  )
  select coalesce(jsonb_object_agg(p.id,
    case when p.id = p_me then private.player_json(p, 'own', p_last_initial) else
      jsonb_strip_nulls(jsonb_build_object(
        'uid', p.id,
        'empId', case when p_admin then p.emp_id when length(coalesce(p.emp_id, '')) <= 2 then '••' else '••' || right(p.emp_id, 2) end,
        'email', case when p_admin then p.email end,
        'name', case when p_admin or not p_last_initial then p.name else private.public_name(p.name, true) end,
        'unitType', p.unit_type, 'unit', p.unit, 'look', p.look,
        'consentAt', p.consent_at, 'createdAt', p.created_at, 'updatedAt', p.updated_at,
        'demo', case when p.demo then true end, 'locked', case when p.locked then true end))
      || case when p.equipped is null then '{}'::jsonb else jsonb_build_object('equipped', p.equipped) end
      || case when p.purchases is null then '{}'::jsonb else jsonb_build_object('purchases', p.purchases) end
      || case when p_admin and p.logins is not null then jsonb_build_object('logins', p.logins) else '{}'::jsonb end
      || jsonb_build_object('runs', coalesce(x.runs, '{}'::jsonb))
    end), '{}'::jsonb)
  from public.players p left join plays x on x.player_id = p.id
  where p.tenant_id = p_tid
$$;

create or replace function public.tenant_snapshot(p_tid text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t public.tenants; role text; admin boolean; me text; cfg jsonb; li boolean;
  players jsonb; games jsonb; gifts jsonb; dq jsonb;
begin
  t := private.tenant_row(p_tid);
  role := case when public.is_super() then 'owner' else public.tenant_role(p_tid) end;
  admin := role is not null;
  if not admin and t.status <> 'active' then perform private.err('suspended', 'This company''s account is paused.'); end if;
  me := public.my_player_id(p_tid);
  cfg := private.cfg_norm(t.cfg, t.template);
  li := coalesce((cfg ->> 'lastInitialOnly')::boolean, false);

  if admin then
    players := private.players_json(p_tid, true, null, false);
    select coalesce(jsonb_object_agg(q.id, private.game_json(q, coalesce(k.explains, '{}'::jsonb))), '{}'::jsonb) into games
    from public.quizzes q left join public.quiz_keys k on k.tenant_id = q.tenant_id and k.gid = q.id where q.tenant_id = p_tid;
  elsif me is not null then
    players := private.players_json(p_tid, false, me, li);
    select coalesce(jsonb_object_agg(q.id, private.game_json(q)), '{}'::jsonb) into games
    from public.quizzes q where q.tenant_id = p_tid and q.status in ('live', 'closed') and q.kind <> 'live';
  else
    -- not linked to a player card yet: tenant settings only
    players := '{}'::jsonb; games := '{}'::jsonb;
  end if;

  if admin or me is not null then
    select coalesce(jsonb_object_agg(g.id, private.gift_json(g)), '{}'::jsonb) into gifts from public.gifts g where g.tenant_id = p_tid;
    select jsonb_build_object('runs', coalesce((select x.runs from public.disqualified x where x.tenant_id = p_tid), '{}'::jsonb)) into dq;
  else
    gifts := '{}'::jsonb; dq := '{"runs":{}}'::jsonb;
  end if;

  return jsonb_build_object(
    'tenant', private.tenant_json(t),
    'games', games, 'players', players, 'gifts', gifts, 'dq', dq,
    'keys', case when admin then coalesce((select jsonb_object_agg(k.gid, jsonb_build_object('gid', k.gid, 'answers', k.answers, 'updatedAt', k.updated_at))
      from public.quiz_keys k where k.tenant_id = p_tid), '{}'::jsonb) else '{}'::jsonb end,
    'roster', case when admin then (select jsonb_build_object('salt', r.salt, 'hashes', to_jsonb(r.hashes), 'updatedAt', r.updated_at)
      from public.rosters r where r.tenant_id = p_tid) end,
    'audit', case when admin then coalesce((select jsonb_agg(private.audit_json(a) order by a.at desc)
      from (select * from public.audit_log a where a.tenant_id = p_tid order by a.at desc limit 2000) a), '[]'::jsonb) else '[]'::jsonb end,
    'admins', case when admin then coalesce((select jsonb_agg(private.member_json(m) order by m.invited_at)
      from public.tenant_members m where m.tenant_id = p_tid), '[]'::jsonb) else '[]'::jsonb end,
    'polls', case when admin then coalesce((select jsonb_object_agg(p.id, private.poll_json(p, true))
      from public.polls p where p.tenant_id = p_tid), '{}'::jsonb) else '{}'::jsonb end,
    'live', case when admin then coalesce((select jsonb_agg(private.live_json(s) order by s.created_at desc)
      from (select * from public.live_sessions s where s.tenant_id = p_tid order by s.created_at desc limit 30) s), '[]'::jsonb) else '[]'::jsonb end
  );
end $$;

-- A fingerprint of everything the snapshot shows this caller. Every insert, update or delete gives the row a new
-- xmin (or changes the count), so no triggers and no extra writes are needed.
create or replace function public.tenant_snapshot_since(p_tid text, p_rev text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t public.tenants; role text; me text; v text;
begin
  t := private.tenant_row(p_tid);
  role := case when public.is_super() then 'owner' else public.tenant_role(p_tid) end;
  if role is null and t.status <> 'active' then perform private.err('suspended', 'This company''s account is paused.'); end if;
  me := public.my_player_id(p_tid);
  select md5(concat_ws('|', 'v1', role, me,
    (select x.xmin::text from public.tenants x where x.id = p_tid),
    case when role is not null or me is not null then concat_ws('|',
      (select concat_ws(',', count(*), sum(x.xmin::text::bigint), max(x.xmin::text::bigint)) from public.players x where x.tenant_id = p_tid),
      (select concat_ws(',', count(*), sum(x.xmin::text::bigint), max(x.xmin::text::bigint)) from public.runs x where x.tenant_id = p_tid),
      (select concat_ws(',', count(*), sum(x.xmin::text::bigint), max(x.xmin::text::bigint)) from public.quizzes x where x.tenant_id = p_tid),
      (select concat_ws(',', count(*), sum(x.xmin::text::bigint), max(x.xmin::text::bigint)) from public.gifts x where x.tenant_id = p_tid),
      (select concat_ws(',', count(*), sum(x.xmin::text::bigint)) from public.disqualified x where x.tenant_id = p_tid)) end,
    case when role is not null then concat_ws('|',
      (select concat_ws(',', count(*), sum(x.xmin::text::bigint), max(x.xmin::text::bigint)) from public.quiz_keys x where x.tenant_id = p_tid),
      (select concat_ws(',', count(*), sum(x.xmin::text::bigint)) from public.rosters x where x.tenant_id = p_tid),
      (select concat_ws(',', count(*), sum(x.xmin::text::bigint), max(x.xmin::text::bigint)) from public.audit_log x where x.tenant_id = p_tid),
      (select concat_ws(',', count(*), sum(x.xmin::text::bigint), max(x.xmin::text::bigint)) from public.tenant_members x where x.tenant_id = p_tid),
      (select concat_ws(',', count(*), sum(x.xmin::text::bigint), max(x.xmin::text::bigint)) from public.polls x where x.tenant_id = p_tid),
      (select concat_ws(',', count(*), sum(x.xmin::text::bigint), max(x.xmin::text::bigint)) from public.live_sessions x where x.tenant_id = p_tid)) end))
  into v;
  if v = p_rev then return jsonb_build_object('rev', v, 'same', true); end if;
  return jsonb_build_object('rev', v, 'data', public.tenant_snapshot(p_tid));
end $$;

revoke all on function private.players_json(text, boolean, text, boolean) from public, anon, authenticated;
revoke all on function public.tenant_snapshot_since(text, text) from public, anon;
grant execute on function public.tenant_snapshot_since(text, text) to authenticated;

revoke all on function public.live_set_race(text, boolean) from public, anon;
grant execute on function public.live_set_race(text, boolean) to authenticated;

create index if not exists live_answers_tenant_idx on public.live_answers (tenant_id);
create index if not exists live_keys_tenant_idx on public.live_keys (tenant_id);
create index if not exists live_players_tenant_idx on public.live_players (tenant_id);
create index if not exists poll_pulse_tenant_idx on public.poll_pulse (tenant_id);
create index if not exists poll_responses_tenant_idx on public.poll_responses (tenant_id);
create index if not exists profile_results_player_idx on public.profile_results (player_id);

alter policy members_read on public.tenant_members using (public.has_role(tenant_id, 'viewer') or user_id = (select auth.uid()));
alter policy live_players_read on public.live_players using (public.has_role(tenant_id, 'viewer') or auth_uid = (select auth.uid()));
