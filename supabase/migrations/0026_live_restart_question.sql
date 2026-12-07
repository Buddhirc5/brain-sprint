-- Live quiz: the host can restart a question that was skipped (or closed) by mistake.
-- Answers to it are removed, points and streaks go back to how they were when it opened, and the timer restarts.
-- Safe to run more than once. Run after 0025.
alter table public.live_players add column if not exists q_streak int;

create or replace function public.live_control(p_sid text, p_action text, p_arg text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.live_sessions; lk public.live_keys; q jsonb; nplayers int;
begin
  select * into s from public.live_sessions where id = p_sid for update;
  if not found then perform private.err('not_found', 'Game not found.'); end if;
  perform private.req(s.tenant_id, 'host');
  select * into lk from public.live_keys where session_id = p_sid;

  if s.race and p_action in ('start', 'reveal', 'board', 'next') then
    if p_action = 'start' and s.state = 'lobby' then
      update public.live_sessions set state = 'question', q_index = 0, q_started_at = private.now_ms(), question = null, reveal = null where id = p_sid;
      update public.live_players set q_shown_at = private.now_ms() where session_id = p_sid;
    end if;
    return;
  end if;

  if p_action in ('start', 'next') then
    if p_action = 'start' and s.state <> 'lobby' then return; end if;
    if p_action = 'next' and s.q_index + 1 >= jsonb_array_length(lk.questions) then
      update public.live_sessions set state = 'ended', ended_at = private.now_ms(), question = null where id = p_sid;
      return;
    end if;
    -- open question #i (start → 0, next → i + 1)
    q := lk.questions -> (case when p_action = 'start' then 0 else s.q_index + 1 end);
    update public.live_sessions set
      q_index = case when p_action = 'start' then 0 else s.q_index + 1 end,
      state = 'question',
      q_started_at = private.now_ms(),
      q_seconds = greatest(5, least(120, coalesce(nullif(case when jsonb_typeof(q -> 'seconds') = 'number' then trunc((q ->> 'seconds')::numeric)::int end, 0), 20))),
      question = q - 'explain',
      reveal = null
    where id = p_sid;
    -- streaks as the question opens, so a mistaken skip can be undone exactly
    update public.live_players set q_streak = streak where session_id = p_sid;
  elsif p_action = 'reveal' then
    if s.state <> 'question' then return; end if;
    q := lk.questions -> s.q_index;
    perform private.live_settle(p_sid);
    update public.live_sessions set state = 'reveal',
      reveal = private.jclean(jsonb_build_object('canon', coalesce(lk.canon ->> s.q_index, ''), 'counts', private.live_counts(p_sid, q, s.q_index),
        'explain', q -> 'explain'))
    where id = p_sid;
  elsif p_action = 'board' then
    if s.state = 'question' then perform private.live_settle(p_sid); end if;
    update public.live_sessions set state = 'board' where id = p_sid;
  elsif p_action = 'end' then
    update public.live_sessions set state = 'ended', ended_at = private.now_ms(), question = null where id = p_sid;
    select count(*) into nplayers from public.live_players where session_id = p_sid;
    perform private.log_t(s.tenant_id, 'Live game ended', s.title, format('%s players', nplayers));
  elsif p_action = 'reopen' then
    -- undo a skip: take back this question's answers and points, restore streaks, run it again
    if s.state not in ('reveal', 'board') then return; end if;
    update public.live_players p set score = greatest(0, p.score - a.pts)
    from public.live_answers a where a.session_id = p_sid and a.q_index = s.q_index and a.live_player_id = p.id;
    delete from public.live_answers where session_id = p_sid and q_index = s.q_index;
    update public.live_players set streak = coalesce(q_streak, streak), answered_q = null, last_pts = null, last_ok = null
    where session_id = p_sid;
    update public.live_sessions set state = 'question', q_started_at = private.now_ms(), reveal = null,
      last_reveal_q = case when s.q_index > 0 then s.q_index - 1 end
    where id = p_sid;
    perform private.log_t(s.tenant_id, 'Live question restarted', s.title, format('Question %s', s.q_index + 1));
  elsif p_action = 'kick' then
    if p_arg is not null then delete from public.live_players where session_id = p_sid and id = p_arg; end if;
  else
    perform private.err('invalid', 'Unknown action.');
  end if;
end $$;
