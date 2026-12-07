-- 2026-12-07 03:23 KST
-- 응시 시작, 이탈 기록, 제출 (docs/DESIGN.md 3.4, PRD R-04, R-14~R-23)
-- 제한 시간 300초, 시간 판단은 now()로만 한다.

create or replace function public.qz_start_attempt(p_contest_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := public.qz__require_role('player');
  c record;
  v_count int;
  v_order jsonb := '[]'::jsonb;
  q record;
  v_id uuid;
begin
  select starts_at, ends_at into c from public.qz_contests where id = p_contest_id;
  if not found then
    raise exception '막힘: 대회가 없습니다.';
  end if;
  if now() < c.starts_at then
    raise exception '막힘: 아직 시작하지 않은 대회입니다.';
  end if;
  if now() >= c.ends_at then
    raise exception '막힘: 끝난 대회입니다.';
  end if;
  select count(*) into v_count from public.qz_questions where contest_id = p_contest_id and approved;
  if v_count not between 5 and 20 then
    raise exception '막힘: 승인한 문항이 5~20개일 때만 응시할 수 있습니다.';
  end if;
  if exists (select 1 from public.qz_attempts where contest_id = p_contest_id and player_id = v_uid) then
    raise exception '막힘: 이미 응시한 대회입니다. 한 번만 응시할 수 있습니다.';
  end if;

  -- 문항 순서와 문항별 선택지 순서를 섞어 저장한다(새로 고침해도 같은 순서).
  for q in select id from public.qz_questions where contest_id = p_contest_id and approved order by random() loop
    v_order := v_order || jsonb_build_array(jsonb_build_object(
      'question_id', q.id,
      'choice_order', (select jsonb_agg(n order by random()) from generate_series(1, 4) as g(n))));
  end loop;

  insert into public.qz_attempts (contest_id, player_id, question_order)
  values (p_contest_id, v_uid, v_order)
  on conflict (contest_id, player_id) do nothing
  returning id into v_id;
  if v_id is null then
    raise exception '막힘: 이미 응시한 대회입니다. 한 번만 응시할 수 있습니다.';
  end if;
  return v_id;
end;
$$;

create or replace function public.qz_record_leave(p_attempt_id uuid)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_count int;
begin
  if v_uid is null then
    raise exception '막힘: 로그인이 필요합니다.';
  end if;
  update public.qz_attempts set leave_count = leave_count + 1
  where id = p_attempt_id and player_id = v_uid and submitted_at is null
  returning leave_count into v_count;
  if v_count is null then
    raise exception '막힘: 자기 응시를 푸는 중일 때만 기록합니다.';
  end if;
  return v_count;
end;
$$;

create or replace function public.qz_submit_attempt(p_attempt_id uuid, p_answers jsonb)
returns table (score int, is_late boolean)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_variable
declare
  v_uid uuid := public.qz__require_role('player');
  a public.qz_attempts;
  k text;
  v jsonb;
  v_late boolean;
  v_score int;
begin
  select * into a from public.qz_attempts t where t.id = p_attempt_id and t.player_id = v_uid for update;
  if not found then
    raise exception '막힘: 자기 응시만 낼 수 있습니다.';
  end if;
  if a.submitted_at is not null then
    raise exception '막힘: 이미 낸 답안은 고칠 수 없습니다.';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception '막힘: 답안 형식이 잘못되었습니다.';
  end if;
  for k, v in select * from jsonb_each(p_answers) loop
    if not exists (select 1 from jsonb_array_elements(a.question_order) e where e ->> 'question_id' = k) then
      raise exception '막힘: 이 응시에 없는 문항입니다.';
    end if;
    if jsonb_typeof(v) <> 'number' or (v #>> '{}') not in ('1', '2', '3', '4') then
      raise exception '막힘: 선택지 번호는 1~4여야 합니다.';
    end if;
  end loop;

  v_late := now() > a.started_at + interval '300 seconds';

  insert into public.qz_responses (attempt_id, question_id, choice)
  select a.id, j.key::uuid, (j.value #>> '{}')::int from jsonb_each(p_answers) j;

  if v_late then
    v_score := 0;
  else
    select count(*) into v_score
    from public.qz_responses r join public.qz_questions q on q.id = r.question_id
    where r.attempt_id = a.id and r.choice = q.correct_choice;
  end if;

  update public.qz_attempts t set submitted_at = now(), is_late = v_late, score = v_score where t.id = a.id;
  return query select v_score, v_late;
end;
$$;

revoke execute on function
  public.qz_start_attempt(uuid),
  public.qz_record_leave(uuid),
  public.qz_submit_attempt(uuid, jsonb)
from public, anon, authenticated;

grant execute on function
  public.qz_start_attempt(uuid),
  public.qz_record_leave(uuid),
  public.qz_submit_attempt(uuid, jsonb)
to authenticated;
