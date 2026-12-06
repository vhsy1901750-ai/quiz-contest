-- 2026-12-07 03:03 KST
-- 테이블, 제약, 권한 회수, RLS (docs/DESIGN.md 3.1, 3.3)
-- 쓰기는 모두 DB 함수(이후 마이그레이션)로만 한다. 여기서는 읽기 정책만 준다.

-- 앞으로 public에 만드는 함수와 테이블에 anon, authenticated 기본 권한이 붙지 않게 한다.
alter default privileges for role postgres in schema public revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;

create table public.qz_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  role text not null check (role in ('setter', 'player')),
  created_at timestamptz not null default now()
);

create table public.qz_contests (
  id uuid primary key default gen_random_uuid(),
  setter_id uuid not null references public.qz_profiles (user_id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint qz_contests_length check (ends_at - starts_at between interval '6 minutes' and interval '24 hours')
);
create index qz_contests_setter_idx on public.qz_contests (setter_id);

create table public.qz_contest_sources (
  contest_id uuid primary key references public.qz_contests (id) on delete cascade,
  source_text text not null default '' check (char_length(source_text) <= 20000),
  updated_at timestamptz not null default now()
);

create table public.qz_questions (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.qz_contests (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  choices text[] not null check (array_ndims(choices) = 1 and array_length(choices, 1) = 4),
  correct_choice int not null check (correct_choice between 1 and 4),
  approved boolean not null default false,
  criterion text not null default '' check (char_length(criterion) <= 1000),
  evidence text not null default '' check (char_length(evidence) <= 2000),
  evidence_source text not null default '' check (char_length(evidence_source) <= 500),
  created_at timestamptz not null default now()
);
create index qz_questions_contest_idx on public.qz_questions (contest_id);

create table public.qz_attempts (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.qz_contests (id) on delete cascade,
  player_id uuid not null references public.qz_profiles (user_id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score int check (score >= 0),
  is_late boolean,
  leave_count int not null default 0 check (leave_count >= 0),
  question_order jsonb not null,
  constraint qz_attempts_once unique (contest_id, player_id)
);
create index qz_attempts_player_idx on public.qz_attempts (player_id);

create table public.qz_responses (
  attempt_id uuid not null references public.qz_attempts (id) on delete cascade,
  question_id uuid not null references public.qz_questions (id) on delete cascade,
  choice int not null check (choice between 1 and 4),
  primary key (attempt_id, question_id)
);
create index qz_responses_question_idx on public.qz_responses (question_id);

-- 권한: 전부 회수한 뒤 읽기만 필요한 만큼 준다.
revoke all on public.qz_profiles, public.qz_contests, public.qz_contest_sources,
  public.qz_questions, public.qz_attempts, public.qz_responses from public, anon, authenticated;

alter table public.qz_profiles enable row level security;
alter table public.qz_contests enable row level security;
alter table public.qz_contest_sources enable row level security;
alter table public.qz_questions enable row level security;
alter table public.qz_attempts enable row level security;
alter table public.qz_responses enable row level security;

-- 대회 목록: 누구나 읽음
grant select on public.qz_contests to anon, authenticated;
create policy qz_contests_read_all on public.qz_contests
  for select to anon, authenticated using (true);

-- 프로필: 자기 행만
grant select on public.qz_profiles to authenticated;
create policy qz_profiles_read_own on public.qz_profiles
  for select to authenticated using (user_id = (select auth.uid()));

-- 응시: 자기 행만
grant select on public.qz_attempts to authenticated;
create policy qz_attempts_read_own on public.qz_attempts
  for select to authenticated using (player_id = (select auth.uid()));

-- 답안: 자기 응시의 행만
grant select on public.qz_responses to authenticated;
create policy qz_responses_read_own on public.qz_responses
  for select to authenticated using (
    exists (select 1 from public.qz_attempts a where a.id = attempt_id and a.player_id = (select auth.uid()))
  );

-- qz_contest_sources, qz_questions: 정책 없음 = 직접 읽기와 쓰기 모두 차단(함수로만 접근)
