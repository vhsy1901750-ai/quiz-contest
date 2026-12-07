-- 2026-12-07 03:31 KST
-- 읽기 함수 (docs/DESIGN.md 3.4, PRD R-22~R-27, R-33, R-34)
-- 정답 공개 시각 = ends_at + 5분. 정답, 근거, 자료는 주인 출제자 말고는 이 함수들로만, 정해진 때에만 나간다.

create or replace function public.qz__require_owner(p_contest_id uuid)
returns void
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := public.qz__require_role('setter');
begin
  if not exists (select 1 from public.qz_contests where id = p_contest_id and setter_id = v_uid) then
    raise exception '막힘: 자기 대회만 볼 수 있습니다.';
  end if;
end;
$$;

create or replace function public.qz_setter_questions(p_contest_id uuid)
returns table (id uuid, body text, choices text[], correct_choice int, approved boolean,
               criterion text, evidence text, evidence_source text, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.qz__require_owner(p_contest_id);
  return query
    select q.id, q.body, q.choices, q.correct_choice, q.approved, q.criterion, q.evidence, q.evidence_source, q.created_at
    from public.qz_questions q where q.contest_id = p_contest_id
    order by q.created_at, q.id;
end;
$$;

create or replace function public.qz_get_source(p_contest_id uuid)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v text;
begin
  perform public.qz__require_owner(p_contest_id);
  select source_text into v from public.qz_contest_sources where contest_id = p_contest_id;
  return coalesce(v, '');
end;
$$;

create or replace function public.qz_attempt_view(p_attempt_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  a public.qz_attempts;
  v_title text;
  v_questions jsonb;
begin
  if v_uid is null then
    raise exception '막힘: 로그인이 필요합니다.';
  end if;
  select * into a from public.qz_attempts t where t.id = p_attempt_id and t.player_id = v_uid;
  if not found then
    raise exception '막힘: 자기 응시만 볼 수 있습니다.';
  end if;
  select title into v_title from public.qz_contests where id = a.contest_id;
  select jsonb_agg(jsonb_build_object(
           'question_id', q.id,
           'body', q.body,
           'choices', (select jsonb_agg(jsonb_build_object('choice', co.c::int, 'text', q.choices[co.c::int]) order by co.j)
                       from jsonb_array_elements_text(e.item -> 'choice_order') with ordinality as co(c, j)))
         order by e.i)
    into v_questions
  from jsonb_array_elements(a.question_order) with ordinality as e(item, i)
  join public.qz_questions q on q.id = (e.item ->> 'question_id')::uuid;
  return jsonb_build_object(
    'attempt_id', a.id,
    'contest_id', a.contest_id,
    'contest_title', v_title,
    'started_at', a.started_at,
    'deadline', a.started_at + interval '300 seconds',
    'server_now', now(),
    'submitted_at', a.submitted_at,
    'is_late', a.is_late,
    'score', a.score,
    'leave_count', a.leave_count,
    'questions', coalesce(v_questions, '[]'::jsonb));
end;
$$;

create or replace function public.qz_my_result(p_contest_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := public.qz__require_role('player');
  a public.qz_attempts;
  v_reveal_at timestamptz;
  v_revealed boolean;
  v_rows jsonb;
begin
  select * into a from public.qz_attempts t where t.contest_id = p_contest_id and t.player_id = v_uid;
  if not found then
    return null;
  end if;
  select ends_at + interval '5 minutes' into v_reveal_at from public.qz_contests where id = p_contest_id;
  v_revealed := now() >= v_reveal_at;
  select jsonb_agg(jsonb_build_object(
           'question_id', q.id,
           'body', q.body,
           'my_choice_text', case when r.choice is null then null else q.choices[r.choice] end,
           'correct_choice_text', case when v_revealed and a.submitted_at is not null then q.choices[q.correct_choice] end)
         order by e.i)
    into v_rows
  from jsonb_array_elements(a.question_order) with ordinality as e(item, i)
  join public.qz_questions q on q.id = (e.item ->> 'question_id')::uuid
  left join public.qz_responses r on r.attempt_id = a.id and r.question_id = q.id;
  return jsonb_build_object(
    'attempt_id', a.id,
    'started_at', a.started_at,
    'submitted_at', a.submitted_at,
    'is_late', a.is_late,
    'score', a.score,
    'elapsed', case when a.submitted_at is null then null
                    else floor(extract(epoch from a.submitted_at - a.started_at))::int end,
    'revealed', v_revealed,
    'reveal_at', v_reveal_at,
    'rows', coalesce(v_rows, '[]'::jsonb));
end;
$$;

create or replace function public.qz_leaderboard(p_contest_id uuid)
returns table (rank bigint, display_name text, score int, elapsed int)
language sql stable security definer set search_path = ''
as $$
  select rank() over (order by s.score desc, s.elapsed asc), s.display_name, s.score, s.elapsed
  from (
    select p.display_name, a.score, floor(extract(epoch from a.submitted_at - a.started_at))::int as elapsed
    from public.qz_attempts a
    join public.qz_profiles p on p.user_id = a.player_id
    where a.contest_id = p_contest_id and a.submitted_at is not null and a.is_late = false
  ) s
  order by 1, 2;
$$;

create or replace function public.qz_setter_attempts(p_contest_id uuid)
returns table (attempt_id uuid, display_name text, started_at timestamptz, submitted_at timestamptz,
               is_late boolean, score int, leave_count int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform public.qz__require_owner(p_contest_id);
  return query
    select a.id, p.display_name, a.started_at, a.submitted_at, a.is_late, a.score, a.leave_count
    from public.qz_attempts a join public.qz_profiles p on p.user_id = a.player_id
    where a.contest_id = p_contest_id
    order by a.started_at;
end;
$$;

revoke execute on function
  public.qz__require_owner(uuid),
  public.qz_setter_questions(uuid),
  public.qz_get_source(uuid),
  public.qz_attempt_view(uuid),
  public.qz_my_result(uuid),
  public.qz_leaderboard(uuid),
  public.qz_setter_attempts(uuid)
from public, anon, authenticated;

grant execute on function
  public.qz_setter_questions(uuid),
  public.qz_get_source(uuid),
  public.qz_attempt_view(uuid),
  public.qz_my_result(uuid),
  public.qz_setter_attempts(uuid)
to authenticated;

grant execute on function public.qz_leaderboard(uuid) to anon, authenticated;
