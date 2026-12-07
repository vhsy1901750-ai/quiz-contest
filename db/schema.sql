-- 2026-12-07 23:48 KST
-- 퀴즈 대회 앱의 DB 정의(공고 2.7.2). Supabase 프로젝트 cwfbxvugmnywyyuggthk에서 Supabase MCP(execute_sql)로 내보냄.
-- 내보낸 것: qz_ 테이블, 열, 제약, 인덱스, RLS, 정책, 테이블 권한, 함수와 실행 권한
-- 쿼리: pg_attribute, pg_constraint(pg_get_constraintdef), pg_index(pg_get_indexdef), pg_policies,
--       information_schema.role_table_grants, pg_proc(pg_get_functiondef, has_function_privilege)
-- 만든 순서는 supabase/migrations/0001~0006.sql, 설계 설명은 docs/DESIGN.md.
-- 표시 바꿈: qz__norm의 보이지 않는 글자(U+200B 등)는 읽을 수 있게 \u 표기로 적었다(DB에는 실제 글자로 저장됨).

-- ============================================================
-- 테이블과 제약
-- ============================================================

create table public.qz_profiles (
  user_id uuid not null,
  display_name text not null,
  role text not null,
  created_at timestamp with time zone not null default now(),
  constraint qz_profiles_pkey PRIMARY KEY (user_id),
  constraint qz_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint qz_profiles_display_name_check CHECK (((char_length(btrim(display_name)) >= 1) AND (char_length(btrim(display_name)) <= 40))),
  constraint qz_profiles_role_check CHECK ((role = ANY (ARRAY['setter'::text, 'player'::text])))
);

create table public.qz_contests (
  id uuid not null default gen_random_uuid(),
  setter_id uuid not null,
  title text not null,
  starts_at timestamp with time zone not null,
  ends_at timestamp with time zone not null,
  created_at timestamp with time zone not null default now(),
  constraint qz_contests_pkey PRIMARY KEY (id),
  constraint qz_contests_setter_id_fkey FOREIGN KEY (setter_id) REFERENCES qz_profiles(user_id) ON DELETE CASCADE,
  constraint qz_contests_length CHECK ((((ends_at - starts_at) >= '00:06:00'::interval) AND ((ends_at - starts_at) <= '24:00:00'::interval))),
  constraint qz_contests_title_check CHECK (((char_length(btrim(title)) >= 1) AND (char_length(btrim(title)) <= 100)))
);

create table public.qz_contest_sources (
  contest_id uuid not null,
  source_text text not null default ''::text,
  updated_at timestamp with time zone not null default now(),
  constraint qz_contest_sources_pkey PRIMARY KEY (contest_id),
  constraint qz_contest_sources_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES qz_contests(id) ON DELETE CASCADE,
  constraint qz_contest_sources_source_text_check CHECK ((char_length(source_text) <= 20000))
);

create table public.qz_questions (
  id uuid not null default gen_random_uuid(),
  contest_id uuid not null,
  body text not null,
  choices text[] not null,
  correct_choice integer not null,
  approved boolean not null default false,
  criterion text not null default ''::text,
  evidence text not null default ''::text,
  evidence_source text not null default ''::text,
  created_at timestamp with time zone not null default now(),
  constraint qz_questions_pkey PRIMARY KEY (id),
  constraint qz_questions_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES qz_contests(id) ON DELETE CASCADE,
  constraint qz_questions_body_check CHECK (((char_length(btrim(body)) >= 1) AND (char_length(btrim(body)) <= 1000))),
  constraint qz_questions_choices_check CHECK (((array_ndims(choices) = 1) AND (array_length(choices, 1) = 4))),
  constraint qz_questions_correct_choice_check CHECK (((correct_choice >= 1) AND (correct_choice <= 4))),
  constraint qz_questions_criterion_check CHECK ((char_length(criterion) <= 1000)),
  constraint qz_questions_evidence_check CHECK ((char_length(evidence) <= 2000)),
  constraint qz_questions_evidence_source_check CHECK ((char_length(evidence_source) <= 500))
);

create table public.qz_attempts (
  id uuid not null default gen_random_uuid(),
  contest_id uuid not null,
  player_id uuid not null,
  started_at timestamp with time zone not null default now(),
  submitted_at timestamp with time zone,
  score integer,
  is_late boolean,
  leave_count integer not null default 0,
  question_order jsonb not null,
  constraint qz_attempts_once UNIQUE (contest_id, player_id),
  constraint qz_attempts_pkey PRIMARY KEY (id),
  constraint qz_attempts_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES qz_contests(id) ON DELETE CASCADE,
  constraint qz_attempts_player_id_fkey FOREIGN KEY (player_id) REFERENCES qz_profiles(user_id) ON DELETE CASCADE,
  constraint qz_attempts_leave_count_check CHECK ((leave_count >= 0)),
  constraint qz_attempts_score_check CHECK ((score >= 0))
);

create table public.qz_responses (
  attempt_id uuid not null,
  question_id uuid not null,
  choice integer not null,
  constraint qz_responses_pkey PRIMARY KEY (attempt_id, question_id),
  constraint qz_responses_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES qz_attempts(id) ON DELETE CASCADE,
  constraint qz_responses_question_id_fkey FOREIGN KEY (question_id) REFERENCES qz_questions(id) ON DELETE CASCADE,
  constraint qz_responses_choice_check CHECK (((choice >= 1) AND (choice <= 4)))
);

-- ============================================================
-- 인덱스(기본 키, unique 제외)
-- ============================================================

CREATE INDEX qz_attempts_player_idx ON public.qz_attempts USING btree (player_id);
CREATE INDEX qz_contests_setter_idx ON public.qz_contests USING btree (setter_id);
CREATE INDEX qz_questions_contest_idx ON public.qz_questions USING btree (contest_id);
CREATE INDEX qz_responses_question_idx ON public.qz_responses USING btree (question_id);

-- ============================================================
-- RLS, 정책, 테이블 권한
-- qz_questions, qz_contest_sources: 정책 없음 + 권한 없음 = 직접 읽기, 쓰기 모두 차단(아래 함수로만 접근)
-- 모든 쓰기는 함수로만 한다(테이블 INSERT, UPDATE, DELETE 권한 없음).
-- ============================================================

alter table public.qz_attempts enable row level security;
alter table public.qz_contest_sources enable row level security;
alter table public.qz_contests enable row level security;
alter table public.qz_profiles enable row level security;
alter table public.qz_questions enable row level security;
alter table public.qz_responses enable row level security;

create policy qz_attempts_read_own on public.qz_attempts as permissive for select to authenticated
  using ((player_id = ( SELECT auth.uid() AS uid)));
create policy qz_contests_read_all on public.qz_contests as permissive for select to anon, authenticated
  using (true);
create policy qz_profiles_read_own on public.qz_profiles as permissive for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));
create policy qz_responses_read_own on public.qz_responses as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM qz_attempts a
  WHERE ((a.id = qz_responses.attempt_id) AND (a.player_id = ( SELECT auth.uid() AS uid))))));

revoke all on public.qz_profiles, public.qz_contests, public.qz_contest_sources,
  public.qz_questions, public.qz_attempts, public.qz_responses from public, anon, authenticated;
grant select on public.qz_attempts to authenticated;
grant select on public.qz_contests to anon;
grant select on public.qz_contests to authenticated;
grant select on public.qz_profiles to authenticated;
grant select on public.qz_responses to authenticated;

-- ============================================================
-- 함수(모두 security definer, search_path 비움, 위반은 '막힘: …')
-- qz__로 시작하는 내부 도우미는 누구도 직접 실행할 수 없다.
-- ============================================================

CREATE OR REPLACE FUNCTION public.qz__check_question(p_body text, p_choices text[], p_correct_choice integer, p_criterion text, p_evidence text, p_evidence_source text)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v text;
begin
  if p_body is null or btrim(p_body) = '' or char_length(p_body) > 1000 then
    raise exception '막힘: 본문을 1~1000자로 넣어 주세요.';
  end if;
  if p_choices is null or array_ndims(p_choices) <> 1 or coalesce(array_length(p_choices, 1), 0) <> 4 then
    raise exception '막힘: 선택지는 4개여야 합니다.';
  end if;
  foreach v in array p_choices loop
    if v is null or btrim(v) = '' or char_length(v) > 200 then
      raise exception '막힘: 선택지를 모두 1~200자로 넣어 주세요.';
    end if;
  end loop;
  if p_correct_choice is null or p_correct_choice not between 1 and 4 then
    raise exception '막힘: 정답은 1~4 가운데 하나여야 합니다.';
  end if;
  if char_length(coalesce(p_criterion, '')) > 1000
     or char_length(coalesce(p_evidence, '')) > 2000
     or char_length(coalesce(p_evidence_source, '')) > 500 then
    raise exception '막힘: 판단 기준, 근거, 출처가 너무 깁니다.';
  end if;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz__lock_question_for_owner(p_question_id uuid)
 RETURNS qz_questions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q public.qz_questions;
begin
  select * into q from public.qz_questions where id = p_question_id for update;
  if not found then
    raise exception '막힘: 자기 대회만 고칠 수 있습니다.';
  end if;
  perform public.qz__require_owner_before_start(q.contest_id);
  return q;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz__norm(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select btrim(regexp_replace(
    regexp_replace(coalesce(p, ''), '[​‌‍⁠﻿]', '', 'g'),
    '[\s 　]+', ' ', 'g'))
$function$
;
CREATE OR REPLACE FUNCTION public.qz__require_owner(p_contest_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.qz__require_role('setter');
begin
  if not exists (select 1 from public.qz_contests where id = p_contest_id and setter_id = v_uid) then
    raise exception '막힘: 자기 대회만 볼 수 있습니다.';
  end if;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz__require_owner_before_start(p_contest_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.qz__require_role('setter');
  c record;
begin
  select setter_id, starts_at into c from public.qz_contests where id = p_contest_id for update;
  if not found or c.setter_id <> v_uid then
    raise exception '막힘: 자기 대회만 고칠 수 있습니다.';
  end if;
  if now() >= c.starts_at then
    raise exception '막힘: 시작한 대회는 고칠 수 없습니다.';
  end if;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz__require_role(p_role text)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    raise exception '막힘: 로그인이 필요합니다.';
  end if;
  select role into v_role from public.qz_profiles where user_id = v_uid;
  if v_role is null then
    raise exception '막힘: 역할을 먼저 골라 주세요.';
  end if;
  if p_role is not null and v_role <> p_role then
    raise exception '막힘: %만 할 수 있습니다.', case p_role when 'setter' then '출제자' else '응시자' end;
  end if;
  return v_uid;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz_add_question(p_contest_id uuid, p_body text, p_choices text[], p_correct_choice integer, p_criterion text, p_evidence text, p_evidence_source text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
begin
  perform public.qz__require_owner_before_start(p_contest_id);
  perform public.qz__check_question(p_body, p_choices, p_correct_choice, p_criterion, p_evidence, p_evidence_source);
  if (select count(*) from public.qz_questions where contest_id = p_contest_id) >= 100 then
    raise exception '막힘: 한 대회의 문항은 100개까지입니다.';
  end if;
  insert into public.qz_questions
    (contest_id, body, choices, correct_choice, approved, criterion, evidence, evidence_source)
  values (
    p_contest_id, btrim(p_body), array(select btrim(x) from unnest(p_choices) with ordinality t(x, n) order by n),
    p_correct_choice, false,
    btrim(coalesce(p_criterion, '')), btrim(coalesce(p_evidence, '')), btrim(coalesce(p_evidence_source, '')))
  returning id into v_id;
  return v_id;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz_approve_question(p_question_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q public.qz_questions := public.qz__lock_question_for_owner(p_question_id);
  v_source text;
  v_count int;
begin
  if q.approved then
    raise exception '막힘: 이미 승인한 문항입니다.';
  end if;
  if (q.body || ' ' || array_to_string(q.choices, ' ')) ~ '(가장|최초|최고|제일|최대|최소)'
     and public.qz__norm(q.criterion) = '' then
    raise exception '막힘: 최상급 표현이 있으면 판단 기준을 적어야 합니다.';
  end if;
  if public.qz__norm(q.evidence) = '' then
    raise exception '막힘: 근거 문장을 적어야 합니다.';
  end if;
  if char_length(public.qz__norm(q.evidence)) < 5 then
    raise exception '막힘: 근거 문장은 자료에서 따온 5글자 이상의 문장이어야 합니다.';
  end if;
  select source_text into v_source from public.qz_contest_sources where contest_id = q.contest_id;
  if strpos(public.qz__norm(v_source), public.qz__norm(q.evidence)) = 0 then
    raise exception '막힘: 근거 문장이 대회 자료에 없습니다.';
  end if;
  if public.qz__norm(q.evidence_source) = '' then
    raise exception '막힘: 근거의 출처를 적어야 합니다.';
  end if;
  if (select count(distinct public.qz__norm(x)) from unnest(q.choices) as t(x)) <> 4 then
    raise exception '막힘: 선택지 4개는 서로 달라야 합니다.';
  end if;
  select count(*) into v_count from public.qz_questions where contest_id = q.contest_id and approved;
  if v_count >= 20 then
    raise exception '막힘: 승인 문항은 20개까지입니다.';
  end if;
  update public.qz_questions set approved = true where id = q.id;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz_attempt_view(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.qz_create_contest(p_title text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone, p_source_text text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := public.qz__require_role('setter');
  v_id uuid;
begin
  if p_title is null or btrim(p_title) = '' or char_length(btrim(p_title)) > 100 then
    raise exception '막힘: 대회 이름을 1~100자로 넣어 주세요.';
  end if;
  if p_starts_at is null or p_ends_at is null then
    raise exception '막힘: 시작 시각과 종료 시각을 넣어 주세요.';
  end if;
  if p_starts_at <= now() then
    raise exception '막힘: 시작 시각은 지금 이후여야 합니다.';
  end if;
  if p_ends_at - p_starts_at < interval '6 minutes' or p_ends_at - p_starts_at > interval '24 hours' then
    raise exception '막힘: 대회 길이는 6분 이상 24시간 이하여야 합니다.';
  end if;
  if char_length(coalesce(p_source_text, '')) > 20000 then
    raise exception '막힘: 자료는 2만 자 이하여야 합니다.';
  end if;
  insert into public.qz_contests (setter_id, title, starts_at, ends_at)
  values (v_uid, btrim(p_title), p_starts_at, p_ends_at)
  returning id into v_id;
  insert into public.qz_contest_sources (contest_id, source_text) values (v_id, coalesce(p_source_text, ''));
  return v_id;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz_create_profile(p_display_name text, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception '막힘: 로그인이 필요합니다.';
  end if;
  if p_role is null or p_role not in ('setter', 'player') then
    raise exception '막힘: 역할은 출제자 또는 응시자여야 합니다.';
  end if;
  if p_display_name is null or btrim(p_display_name) = '' or char_length(btrim(p_display_name)) > 40 then
    raise exception '막힘: 이름을 1~40자로 넣어 주세요.';
  end if;
  insert into public.qz_profiles (user_id, display_name, role)
  values (v_uid, btrim(p_display_name), p_role)
  on conflict (user_id) do nothing;
  if not found then
    raise exception '막힘: 역할은 이미 정해져 바꿀 수 없습니다.';
  end if;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz_delete_question(p_question_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q public.qz_questions := public.qz__lock_question_for_owner(p_question_id);
begin
  delete from public.qz_questions where id = q.id;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz_get_source(p_contest_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v text;
begin
  perform public.qz__require_owner(p_contest_id);
  select source_text into v from public.qz_contest_sources where contest_id = p_contest_id;
  return coalesce(v, '');
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz_leaderboard(p_contest_id uuid)
 RETURNS TABLE(rank bigint, display_name text, score integer, elapsed integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select rank() over (order by s.score desc, s.elapsed asc), s.display_name, s.score, s.elapsed
  from (
    select p.display_name, a.score, floor(extract(epoch from a.submitted_at - a.started_at))::int as elapsed
    from public.qz_attempts a
    join public.qz_profiles p on p.user_id = a.player_id
    where a.contest_id = p_contest_id and a.submitted_at is not null and a.is_late = false
  ) s
  order by 1, 2;
$function$
;
CREATE OR REPLACE FUNCTION public.qz_my_result(p_contest_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.qz_record_leave(p_attempt_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.qz_save_source(p_contest_id uuid, p_source_text text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_missing int;
begin
  perform public.qz__require_owner_before_start(p_contest_id);
  if char_length(coalesce(p_source_text, '')) > 20000 then
    raise exception '막힘: 자료는 2만 자 이하여야 합니다.';
  end if;
  select count(*) into v_missing from public.qz_questions q
  where q.contest_id = p_contest_id and q.approved
    and strpos(public.qz__norm(p_source_text), public.qz__norm(q.evidence)) = 0;
  if v_missing > 0 then
    raise exception '막힘: 승인한 문항 %개의 근거 문장이 새 자료에 없습니다. 그 문항의 승인을 취소한 뒤 저장해 주세요.', v_missing;
  end if;
  insert into public.qz_contest_sources (contest_id, source_text, updated_at)
  values (p_contest_id, coalesce(p_source_text, ''), now())
  on conflict (contest_id) do update set source_text = excluded.source_text, updated_at = now();
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz_setter_attempts(p_contest_id uuid)
 RETURNS TABLE(attempt_id uuid, display_name text, started_at timestamp with time zone, submitted_at timestamp with time zone, is_late boolean, score integer, leave_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.qz__require_owner(p_contest_id);
  return query
    select a.id, p.display_name, a.started_at, a.submitted_at, a.is_late, a.score, a.leave_count
    from public.qz_attempts a join public.qz_profiles p on p.user_id = a.player_id
    where a.contest_id = p_contest_id
    order by a.started_at;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz_setter_questions(p_contest_id uuid)
 RETURNS TABLE(id uuid, body text, choices text[], correct_choice integer, approved boolean, criterion text, evidence text, evidence_source text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.qz__require_owner(p_contest_id);
  return query
    select q.id, q.body, q.choices, q.correct_choice, q.approved, q.criterion, q.evidence, q.evidence_source, q.created_at
    from public.qz_questions q where q.contest_id = p_contest_id
    order by q.created_at, q.id;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz_start_attempt(p_contest_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.qz_submit_attempt(p_attempt_id uuid, p_answers jsonb)
 RETURNS TABLE(score integer, is_late boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$
;
CREATE OR REPLACE FUNCTION public.qz_unapprove_question(p_question_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q public.qz_questions := public.qz__lock_question_for_owner(p_question_id);
begin
  if not q.approved then
    raise exception '막힘: 승인하지 않은 문항입니다.';
  end if;
  update public.qz_questions set approved = false where id = q.id;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.qz_update_question(p_question_id uuid, p_body text, p_choices text[], p_correct_choice integer, p_criterion text, p_evidence text, p_evidence_source text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  q public.qz_questions := public.qz__lock_question_for_owner(p_question_id);
begin
  if q.approved then
    raise exception '막힘: 승인한 문항은 고칠 수 없습니다. 승인을 취소한 뒤 고쳐 주세요.';
  end if;
  perform public.qz__check_question(p_body, p_choices, p_correct_choice, p_criterion, p_evidence, p_evidence_source);
  update public.qz_questions set
    body = btrim(p_body),
    choices = array(select btrim(x) from unnest(p_choices) with ordinality t(x, n) order by n),
    correct_choice = p_correct_choice,
    criterion = btrim(coalesce(p_criterion, '')),
    evidence = btrim(coalesce(p_evidence, '')),
    evidence_source = btrim(coalesce(p_evidence_source, ''))
  where id = q.id;
end;
$function$
;

-- ============================================================
-- 함수 실행 권한: 모두 public, anon, authenticated에서 회수한 뒤 아래만 준다.
-- ============================================================

revoke execute on function
  public.qz__check_question(text, text[], integer, text, text, text),
  public.qz__lock_question_for_owner(uuid),
  public.qz__norm(text),
  public.qz__require_owner(uuid),
  public.qz__require_owner_before_start(uuid),
  public.qz__require_role(text),
  public.qz_add_question(uuid, text, text[], integer, text, text, text),
  public.qz_approve_question(uuid),
  public.qz_attempt_view(uuid),
  public.qz_create_contest(text, timestamp with time zone, timestamp with time zone, text),
  public.qz_create_profile(text, text),
  public.qz_delete_question(uuid),
  public.qz_get_source(uuid),
  public.qz_leaderboard(uuid),
  public.qz_my_result(uuid),
  public.qz_record_leave(uuid),
  public.qz_save_source(uuid, text),
  public.qz_setter_attempts(uuid),
  public.qz_setter_questions(uuid),
  public.qz_start_attempt(uuid),
  public.qz_submit_attempt(uuid, jsonb),
  public.qz_unapprove_question(uuid),
  public.qz_update_question(uuid, text, text[], integer, text, text, text)
from public, anon, authenticated;

grant execute on function qz_add_question(uuid,text,text[],integer,text,text,text) to authenticated;
grant execute on function qz_approve_question(uuid) to authenticated;
grant execute on function qz_attempt_view(uuid) to authenticated;
grant execute on function qz_create_contest(text,timestamp with time zone,timestamp with time zone,text) to authenticated;
grant execute on function qz_create_profile(text,text) to authenticated;
grant execute on function qz_delete_question(uuid) to authenticated;
grant execute on function qz_get_source(uuid) to authenticated;
grant execute on function qz_leaderboard(uuid) to anon, authenticated;
grant execute on function qz_my_result(uuid) to authenticated;
grant execute on function qz_record_leave(uuid) to authenticated;
grant execute on function qz_save_source(uuid,text) to authenticated;
grant execute on function qz_setter_attempts(uuid) to authenticated;
grant execute on function qz_setter_questions(uuid) to authenticated;
grant execute on function qz_start_attempt(uuid) to authenticated;
grant execute on function qz_submit_attempt(uuid,jsonb) to authenticated;
grant execute on function qz_unapprove_question(uuid) to authenticated;
grant execute on function qz_update_question(uuid,text,text[],integer,text,text,text) to authenticated;
