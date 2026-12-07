-- 2026-12-07 03:18 KST
-- 승인, 승인 취소, 수정, 삭제 (docs/DESIGN.md 3.4, PRD R-07, R-09, R-11)

-- 내부 도우미: 문항을 잠그고, 그 대회의 주인이며 시작 전인지 확인한 뒤 문항을 돌려준다.
create or replace function public.qz__lock_question_for_owner(p_question_id uuid)
returns public.qz_questions
language plpgsql security definer set search_path = ''
as $$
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
$$;

-- 내부 도우미: 공백 묶음을 한 칸으로 줄이고 앞뒤 공백을 없앤다.
create or replace function public.qz__norm(p text)
returns text
language sql immutable security definer set search_path = ''
as $$ select btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')) $$;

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

create or replace function public.qz_unapprove_question(p_question_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  q public.qz_questions := public.qz__lock_question_for_owner(p_question_id);
begin
  if not q.approved then
    raise exception '막힘: 승인하지 않은 문항입니다.';
  end if;
  update public.qz_questions set approved = false where id = q.id;
end;
$$;

create or replace function public.qz_update_question(
  p_question_id uuid, p_body text, p_choices text[], p_correct_choice int,
  p_criterion text, p_evidence text, p_evidence_source text)
returns void
language plpgsql security definer set search_path = ''
as $$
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
$$;

create or replace function public.qz_delete_question(p_question_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  q public.qz_questions := public.qz__lock_question_for_owner(p_question_id);
begin
  delete from public.qz_questions where id = q.id;
end;
$$;

revoke execute on function
  public.qz__lock_question_for_owner(uuid),
  public.qz__norm(text),
  public.qz_approve_question(uuid),
  public.qz_unapprove_question(uuid),
  public.qz_update_question(uuid, text, text[], int, text, text, text),
  public.qz_delete_question(uuid)
from public, anon, authenticated;

grant execute on function
  public.qz_approve_question(uuid),
  public.qz_unapprove_question(uuid),
  public.qz_update_question(uuid, text, text[], int, text, text, text),
  public.qz_delete_question(uuid)
to authenticated;
