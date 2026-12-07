-- 2026-12-07 03:12 KST
-- 프로필, 대회, 자료, 문항 추가 함수 (docs/DESIGN.md 3.4)
-- 모든 함수: security definer, search_path 비움, 위반은 '막힘: …'

-- 내부 도우미: 로그인과 역할 확인. 클라이언트는 실행할 수 없다(기본 권한 회수).
create or replace function public.qz__require_role(p_role text)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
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
$$;

-- 내부 도우미: 대회 주인이고 아직 시작 전인지 확인. 대회 행을 잠가 시작 순간의 경쟁을 줄인다.
create or replace function public.qz__require_owner_before_start(p_contest_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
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
$$;

-- 내부 도우미: 문항 입력 검사
create or replace function public.qz__check_question(
  p_body text, p_choices text[], p_correct_choice int,
  p_criterion text, p_evidence text, p_evidence_source text)
returns void
language plpgsql immutable security definer set search_path = ''
as $$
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
$$;

create or replace function public.qz_create_profile(p_display_name text, p_role text)
returns void
language plpgsql security definer set search_path = ''
as $$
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
$$;

create or replace function public.qz_create_contest(
  p_title text, p_starts_at timestamptz, p_ends_at timestamptz, p_source_text text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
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
$$;

create or replace function public.qz_save_source(p_contest_id uuid, p_source_text text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.qz__require_owner_before_start(p_contest_id);
  if char_length(coalesce(p_source_text, '')) > 20000 then
    raise exception '막힘: 자료는 2만 자 이하여야 합니다.';
  end if;
  insert into public.qz_contest_sources (contest_id, source_text, updated_at)
  values (p_contest_id, coalesce(p_source_text, ''), now())
  on conflict (contest_id) do update set source_text = excluded.source_text, updated_at = now();
end;
$$;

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

-- 실행 권한: public 회수(기본 권한 설정이 있지만 명시), 로그인 사용자에게만
revoke execute on function
  public.qz__require_role(text),
  public.qz__require_owner_before_start(uuid),
  public.qz__check_question(text, text[], int, text, text, text),
  public.qz_create_profile(text, text),
  public.qz_create_contest(text, timestamptz, timestamptz, text),
  public.qz_save_source(uuid, text),
  public.qz_add_question(uuid, text, text[], int, text, text, text)
from public, anon, authenticated;

grant execute on function
  public.qz_create_profile(text, text),
  public.qz_create_contest(text, timestamptz, timestamptz, text),
  public.qz_save_source(uuid, text),
  public.qz_add_question(uuid, text, text[], int, text, text, text)
to authenticated;
