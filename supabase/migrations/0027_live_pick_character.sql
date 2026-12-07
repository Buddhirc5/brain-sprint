-- Live quiz: players choose the character they play as when they join.
-- Safe to run more than once. Run after 0026.
drop function if exists public.live_join(text, text);

create or replace function public.live_join(p_sid text, p_nick text default null, p_look int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid; s public.live_sessions; existing text; card public.players; nm text; lk int; v_nick text; k int := 2; nm_parts jsonb; v_id text;
begin
  uid := private.need_user();
  select * into s from public.live_sessions where id = p_sid for update; -- serialise joins (unique nicknames)
  if not found or s.state = 'ended' then perform private.err('closed', 'This game has ended.'); end if;
  perform 1 from public.tenants where id = s.tenant_id and status = 'active';
  if not found then perform private.err('suspended', 'This company''s account is paused.'); end if;
  select lp.id into existing from public.live_players lp where lp.session_id = p_sid and lp.auth_uid = uid;
  if existing is not null then return jsonb_build_object('livePlayerId', existing); end if;
  if (select count(*) from public.live_players where session_id = p_sid) >= 1000 then perform private.err('closed', 'This game is full.'); end if;
  select * into card from public.players where tenant_id = s.tenant_id and auth_uid = uid and not locked;
  if found then
    nm_parts := private.first_last_initial(card.name);
    nm := (nm_parts ->> 'first') || case when nm_parts ->> 'lastInitial' <> '' then ' ' || (nm_parts ->> 'lastInitial') else '' end;
    lk := card.look;
  else
    if not s.guests then perform private.err('auth', 'Sign in with your player card to join this game.'); end if;
    nm := private.clean_name(p_nick);
    if length(nm) < 2 or length(nm) > 16 then perform private.err('invalid', 'Pick a nickname of 2–16 characters.'); end if;
    lk := private.rand_int(16);
    card := null;
  end if;
  -- the character this person picked for this game (players without a pick keep their card's / a random one)
  if p_look is not null and p_look between 0 and 17 then lk := p_look; end if;
  v_nick := nm;
  while exists (select 1 from public.live_players where session_id = p_sid and lower(live_players.nick) = lower(v_nick)) loop
    v_nick := nm || ' ' || k;
    k := k + 1;
  end loop;
  v_id := private.new_id('lp-', 10);
  insert into public.live_players (id, session_id, tenant_id, player_id, auth_uid, nick, look, score, streak, joined_at)
  values (v_id, p_sid, s.tenant_id, card.id, uid, v_nick, lk, 0, 0, private.now_ms());
  return jsonb_build_object('livePlayerId', v_id);
end $$;

revoke all on function public.live_join(text, text, int) from public, anon;
grant execute on function public.live_join(text, text, int) to authenticated;
