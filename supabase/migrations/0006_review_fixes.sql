-- 2026-12-07 23:39 KST
-- 보안 리뷰어 지적 3건 수정(재현 시험: tests/db/approve.test.ts의 review #1~#3, 고치기 전 커밋 0126bce)
-- #1 승인 뒤 자료를 바꿔 승인 문항의 근거가 자료에서 사라지는 것을 막는다.
-- #2 폭 없는 공백 등 보이지 않는 글자를 빈 글로 보고, 근거 문장은 5글자 이상이어야 한다.
-- #3 대회당 문항은 100개까지(AI 초안 남용 방지).

-- #2 정규화: 폭 없는 글자를 지우고, 공백 묶음(줄바꿈, 줄바꿈 없는 공백, 전각 공백 포함)을 한 칸으로 줄인다.
create or replace function public.qz__norm(p text)
returns text
language sql immutable security definer set search_path = ''
as $$
  select btrim(regexp_replace(
    regexp_replace(coalesce(p, ''), '[​‌‍⁠﻿]', '', 'g'),
    '[\s 　]+', ' ', 'g'))
$$;

-- #1 자료 저장: 승인한 문항의 근거가 새 자료에 모두 남아 있어야 한다.
create or replace function public.qz_save_source(p_contest_id uuid, p_source_text text)
returns void
language plpgsql security definer set search_path = ''
as $$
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
$$;

-- #2 승인: 근거 문장 5글자 이상(그 밖은 0003과 같음)
create or replace function public.qz_approve_question(p_question_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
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
$$;

-- #3 문항 추가: 대회당 100개까지(그 밖은 0002와 같음)
create or replace function public.qz_add_question(
  p_contest_id uuid, p_body text, p_choices text[], p_correct_choice int,
  p_criterion text, p_evidence text, p_evidence_source text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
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
$$;

-- create or replace는 기존 권한을 유지하지만, 명시해 둔다.
revoke execute on function public.qz__norm(text) from public, anon, authenticated;
revoke execute on function
  public.qz_save_source(uuid, text),
  public.qz_approve_question(uuid),
  public.qz_add_question(uuid, text, text[], int, text, text, text)
from public, anon;
grant execute on function
  public.qz_save_source(uuid, text),
  public.qz_approve_question(uuid),
  public.qz_add_question(uuid, text, text[], int, text, text, text)
to authenticated;
