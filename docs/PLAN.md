<!-- 2026-12-07 02:07 KST -->

# 퀴즈 대회 앱 구현 계획

> **에이전트 작업자용:** 필수 하위 스킬은 superpowers:subagent-driven-development(권장) 또는 superpowers:executing-plans. 단계는 체크박스(`- [ ]`)로 추적한다.

**목표:** `docs/DESIGN.md`대로 공정한 퀴즈 대회 앱을 만들어 Vercel에 배포하고, 공고의 채점 순서와 허점 점검을 통과시킨다.

**구조:** 규칙은 Supabase의 DB 함수(security definer)에 모으고, 테이블은 권한 회수와 RLS로 직접 접근을 막는다. Next.js 서버는 사용자 JWT로 DB 함수를 부르고 화면을 그린다.

**기술:** Next.js 16(App Router, TypeScript), @supabase/ssr 0.12, @supabase/supabase-js 2.120, 오픈라우터, Vitest(단위, DB 시험), Playwright(화면 시험), Vercel, Supabase(프로젝트 `cwfbxvugmnywyyuggthk`).

**설계:** `docs/DESIGN.md`, 요구사항 `docs/PRD.md`(R-01~R-35). 둘 다 함께 읽는다.

## 전역 제약

- 테이블 이름은 모두 `qz_`로 시작하고, 공고 2.7.3의 테이블과 열 이름을 그대로 쓴다.
- `data-testid`는 공고 2.6절의 이름만 쓴다(철자 그대로). 화면마다 `result`는 1개.
- `result` 첫 낱말: 「제출」, 「지각」, 「막힘」, 「실패」.
- `rank`, `score`, `elapsed` 칸에는 숫자만 쓴다.
- `submitter` 글: `1939 박윤진`. `build-sha`: `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` 앞 7자리(없으면 `local`).
- 제한 시간 300초, 정답 공개 = `ends_at + interval '5 minutes'`, 대회 길이 6분 이상 24시간 이하, 승인 문항 5~20개.
- 최상급 낱말: 가장, 최초, 최고, 제일, 최대, 최소.
- 시각 칸 입력: `2026-12-15T09:00`(한국 시각으로 해석), `2026-12-15T09:00:00+09:00`.
- 키: `OPENROUTER_API_KEY`, `SUPABASE_SECRET_KEY`는 `NEXT_PUBLIC_` 없이 서버나 로컬에만. Vercel에는 secret 키를 넣지 않는다.
- 한국어 문구: 가운뎃점 대신 쉼표, 완결된 문장은 마침표, 보조용언 띄어쓰기. 새 파일 첫머리에 생성 일시 주석(`Get-Date`로 확인).
- 실제 사람 이름을 시험 데이터에 쓰지 않는다(시험출제자1, 시험응시자1 같은 이름만).
- 클로드의 결과에서 틀린 곳이 나오면 고치기 전에 그 상태를 먼저 커밋한다(공고 1.2절).

## 리뷰에서 특히 볼 것

1. 초 없는 `datetime-local` 값을 UTC 서버(Vercel)에서 해석 → 반드시 한국 시각. Task 6의 `parseKstInput` 시험이 고정한다.
2. 제한 시간이 지난 뒤 응시 화면에 다시 들어옴 → 문항과 제출 단추가 남아 있고 제출은 「지각」, 0점. Task 5 DB 시험과 Task 11 화면 시험.
3. 응시 시작과 제출을 동시에 두 번 보냄 → 하나만 성공. Task 5의 `Promise.all` 시험.
4. 자료에서 여러 줄에 걸친 문장을 근거로 붙여 넣음(줄바꿈, 공백 차이) → 공백 묶음을 한 칸으로 줄인 뒤 포함 여부를 비교해 승인된다. 자료에 없는 문장은 막힌다. Task 4 시험. (설계의 「앞뒤 공백만 무시」를 「공백 묶음 정규화」로 구체화함)
5. 최상급 낱말이 본문이 아니라 선택지에만 있음, AI 초안의 근거 출처가 빔 → 승인이 막힌다. Task 4 시험.

---

## 파일 구조

```
supabase/migrations/0001_tables.sql        테이블, 제약, 권한 회수, RLS
supabase/migrations/0002_setter_fns.sql    프로필, 대회, 자료, 문항 쓰기 함수
supabase/migrations/0003_approve_fns.sql   승인, 승인 취소, 수정, 삭제
supabase/migrations/0004_attempt_fns.sql   응시 시작, 이탈 기록, 제출
supabase/migrations/0005_read_fns.sql      읽기 함수(출제자 문항, 자료, 응시 화면, 내 결과, 순위표, 응시 목록)
db/schema.sql                              마감 때 MCP로 내보낸 DB 정의
lib/supabase/server.ts                     서버용 Supabase 클라이언트(쿠키 세션)
lib/supabase/browser.ts                    브라우저용(로그인에만 씀)
proxy.ts                                   세션 갱신(Next 16의 middleware 대체. 문서 확인 필요)
lib/time.ts                                parseKstInput, formatKst
lib/rpc.ts                                 resultFromError
lib/ai.ts                                  buildPrompt, parseDrafts, generateDrafts
app/layout.tsx, components/Footer.tsx      build-sha, submitter
app/page.tsx, app/login/page.tsx, components/LoginForm.tsx, app/actions/auth.ts
app/auth/callback/route.ts, lib/safe-next.ts
app/onboarding/page.tsx, app/onboarding/actions.ts
app/contests/new/page.tsx, app/contests/new/actions.ts
app/contests/[id]/page.tsx, app/contests/[id]/actions.ts
components/setter/{SourceForm,QuestionForm,DraftCard,AttemptList}.tsx
components/player/{StartAttempt,MyAnswers}.tsx, components/Leaderboard.tsx, components/ResultBox.tsx
app/contests/[id]/attempt/page.tsx, components/player/AttemptForm.tsx
scripts/seed-grading-accounts.mjs, scripts/grading-accounts.example.json
tests/unit/*.test.ts, tests/db/*.test.ts, tests/db/helpers.ts, tests/e2e/*.spec.ts
CLAUDE.md, README.md, .claude/commands/check-testids.md, .claude/agents/security-reviewer.md, .claude/skills/rls-audit/SKILL.md
```

## 공통 인터페이스

DB 함수(모두 `security definer`, `set search_path = ''`, 위반은 `raise exception '막힘: <까닭>'`):

```sql
qz_create_profile(p_display_name text, p_role text) returns void
qz_create_contest(p_title text, p_starts_at timestamptz, p_ends_at timestamptz, p_source_text text default null) returns uuid
qz_save_source(p_contest_id uuid, p_source_text text) returns void
qz_add_question(p_contest_id uuid, p_body text, p_choices text[], p_correct_choice int,
                p_criterion text, p_evidence text, p_evidence_source text) returns uuid
qz_update_question(p_question_id uuid, p_body text, p_choices text[], p_correct_choice int,
                   p_criterion text, p_evidence text, p_evidence_source text) returns void
qz_delete_question(p_question_id uuid) returns void
qz_approve_question(p_question_id uuid) returns void
qz_unapprove_question(p_question_id uuid) returns void
qz_start_attempt(p_contest_id uuid) returns uuid
qz_record_leave(p_attempt_id uuid) returns int
qz_submit_attempt(p_attempt_id uuid, p_answers jsonb) returns table(score int, is_late boolean)
  -- p_answers: {"<question_id>": 1..4}, 섞기 전 번호. 빈 문항은 키 없음
qz_setter_questions(p_contest_id uuid) returns table(id uuid, body text, choices text[], correct_choice int,
                   approved boolean, criterion text, evidence text, evidence_source text, created_at timestamptz)
qz_get_source(p_contest_id uuid) returns text
qz_attempt_view(p_attempt_id uuid) returns jsonb
  -- {attempt_id, contest_id, started_at, deadline, server_now, submitted_at, is_late, score, leave_count,
  --  questions: [{question_id, body, choices: [{choice: 1..4, text}]}]}  (섞인 순서, 정답 없음)
qz_my_result(p_contest_id uuid) returns jsonb   -- 응시 없으면 null
  -- {attempt_id, submitted_at, is_late, score, elapsed, revealed,
  --  rows: [{question_id, body, my_choice_text|null, correct_choice_text|null}]}  (correct는 revealed일 때만)
qz_leaderboard(p_contest_id uuid) returns table(rank bigint, display_name text, score int, elapsed int)
qz_setter_attempts(p_contest_id uuid) returns table(attempt_id uuid, display_name text, started_at timestamptz,
                   submitted_at timestamptz, is_late boolean, score int, leave_count int)
```

TypeScript:

```ts
// lib/time.ts
parseKstInput(input: string): Date | null
formatKst(iso: string | Date): string            // 예: 2026. 12. 15. 오전 9:00
// lib/rpc.ts
resultFromError(err: { message?: string } | null): string   // 「막힘: …」은 그대로, 그 밖은 「막힘: 요청을 처리하지 못했습니다.」
// lib/safe-next.ts
safeNext(next: string | null): string            // "/"로 시작하고 "//", "/\\"가 아니면 그대로, 아니면 "/"
// lib/ai.ts
type Draft = { body: string; choices: [string, string, string, string]; correct_choice: 1|2|3|4;
               criterion: string; evidence: string }
parseDrafts(raw: string): Draft[]                // 잘못된 항목은 버림
generateDrafts(sourceText: string, opts?: { fetchImpl?: typeof fetch; timeoutMs?: number }): Promise<Draft[]>  // 실패 시 throw
// 서버 액션은 모두 { result: string } 를 돌려준다
```

환경 변수: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `SUPABASE_SECRET_KEY`(로컬 전용), `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA`(Vercel 자동).

---

### Task 1: 프로젝트 뼈대, 하단 표지, 첫 배포

**Files:** Create: Next.js 기본 파일, `components/Footer.tsx`, `app/layout.tsx`, `next.config.ts`(보안 헤더), `.env.example`, `CLAUDE.md`, `vitest.config.ts`, `tests/unit/footer.test.tsx`

**Produces:** `Footer`(모든 화면 아래), `npm test`, `npm run build`

- [ ] **Step 1:** `npx create-next-app@latest . --ts --app --eslint --tailwind --no-src-dir --import-alias "@/*"`(기존 `docs/`가 있는 폴더라 막히면 임시 폴더에 만든 뒤 옮김). Vitest와 Testing Library 설치.
- [ ] **Step 2: 실패하는 시험 작성**

```tsx
test('footer shows build-sha (7 chars) and submitter', () => {
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA = 'abcdef1234567';
  render(<Footer />);
  expect(screen.getByTestId('build-sha').textContent).toBe('abcdef1');
  expect(screen.getByTestId('submitter').textContent).toBe('1939 박윤진');
});
test('footer falls back to "local" without sha', ...)  // textContent === 'local'
```

- [ ] **Step 3:** `npx vitest run tests/unit/footer.test.tsx` → FAIL
- [ ] **Step 4:** `Footer` 구현, `app/layout.tsx`에 넣음. `next.config.ts`에 `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- [ ] **Step 5:** 시험 PASS, `npm run build` 성공.
- [ ] **Step 6:** `CLAUDE.md` 작성: 공고와 PRD, DESIGN 경로, 전역 제약 요약, 「확인했다고 보고하려면 실행한 명령과 출력을 함께 보인다」, 「틀린 곳은 고치기 전에 커밋」.
- [ ] **Step 7:** 커밋, 푸시.
- [ ] **Step 8 [사용자]:** Vercel에서 GitHub 저장소 `quiz-contest`를 가져와 배포. 환경 변수에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`를 넣음.
- [ ] **Step 9:** 배포 주소 첫 화면에서 `build-sha`가 최신 커밋 앞 7자리인지 확인(Playwright MCP 또는 브라우저). `local`이 나오면 Vercel의 시스템 환경 변수 노출 설정을 확인한다.

### Task 2: 테이블, 권한, RLS와 DB 시험 틀

**Files:** Create: `supabase/migrations/0001_tables.sql`, `tests/db/helpers.ts`, `tests/db/direct-access.test.ts`

**Produces:** 테이블 6개(DESIGN 3.1), `tests/db/helpers.ts`의 `admin()`(secret 키 클라이언트), `anon()`, `signedIn(email, password)`, `makeUser(role, name) -> {id, email, password, client}`, `makeStartedContest(setterId, {approved: n}) -> {contestId, questionIds}`(admin이 과거 시작 시각으로 직접 넣음)

- [ ] **Step 1: 실패하는 시험 작성** (`tests/db/direct-access.test.ts`)

```ts
test('anon can list contests', ...)                     // select id,title from qz_contests → error null
test('anon cannot read questions', ...)                 // from('qz_questions').select('*') → data 빈 배열 또는 error
test('player cannot read correct_choice', ...)          // signedIn player, select correct_choice → 행 0개 또는 error
test('nobody can read contest sources directly', ...)   // qz_contest_sources select → 행 0개 또는 error
test('player cannot insert attempt directly', ...)      // insert qz_attempts → error
test('player cannot update own score', ...)             // update qz_attempts set score=99 → 바뀐 행 0개, admin 재확인 score 그대로
test('user cannot update own role', ...)                // update qz_profiles set role='setter' → admin 재확인 role 그대로
test('player reads only own profile and attempts', ...) // 다른 사람 행 0개
```

- [ ] **Step 2:** `npx vitest run tests/db/direct-access.test.ts` → FAIL(테이블 없음)
- [ ] **Step 3:** `0001_tables.sql` 작성. 제약: `role in ('setter','player')`, `ends_at - starts_at between interval '6 minutes' and interval '24 hours'`, `array_length(choices,1) = 4`, `correct_choice between 1 and 4`, `choice between 1 and 4`, `unique(contest_id, player_id)`. 모든 qz 테이블에 `revoke all ... from anon, authenticated`, RLS 켬, DESIGN 3.3 표의 select 정책과 grant만 추가. Supabase MCP `apply_migration`으로 적용.
- [ ] **Step 4:** 시험 PASS. Supabase MCP `get_advisors`(security)로 경고 확인.
- [ ] **Step 5:** 커밋.

### Task 3: 프로필, 대회, 자료, 문항 추가 함수

**Files:** Create: `supabase/migrations/0002_setter_fns.sql`, `tests/db/setter.test.ts`

**Consumes:** Task 2 helpers. **Produces:** `qz_create_profile`, `qz_create_contest`, `qz_save_source`, `qz_add_question`

- [ ] **Step 1: 실패하는 시험 작성**

```ts
test('profile can be created once, second call blocked', ...)   // 두 번째 error.message 가 '막힘'으로 시작
test('player cannot create contest', ...)                        // '막힘'
test('contest start must be in the future', ...)                 // starts = now-1min → '막힘'
test('contest length 5m59s blocked, 6m ok, 24h ok, 24h+1s blocked', ...)
test('setter cannot add question to other setter contest', ...)
test('cannot add question or save source after start', ...)      // makeStartedContest 사용 → '막힘'
test('added question is a draft', ...)                           // admin 조회 approved=false
test('choices must be 4 and correct 1..4', ...)
```

- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 함수 작성. `revoke execute on function ... from public, anon; grant execute ... to authenticated`. MCP로 적용.
- [ ] **Step 4:** PASS 확인, 커밋.

### Task 4: 승인 규칙, 승인 취소, 수정, 삭제

**Files:** Create: `supabase/migrations/0003_approve_fns.sql`, `tests/db/approve.test.ts`

**Produces:** `qz_approve_question`, `qz_unapprove_question`, `qz_update_question`, `qz_delete_question`

- [ ] **Step 1: 실패하는 시험 작성** (자료: `"한라산은 남한에서 가장 높은 산이다.\n높이는 1947미터이다."`)

```ts
test('superlative in body without criterion is blocked', ...)
test('superlative only in a choice without criterion is blocked', ...)
test('superlative with criterion is approved', ...)
test('evidence not in source is blocked', ...)
test('evidence spanning a line break with different whitespace is approved', ...)  // "가장 높은 산이다. 높이는 1947미터이다."
test('empty evidence_source is blocked', ...)
test('duplicate choices (after trim) are blocked', ...)            // ['A','B','A ','C']
test('21st approval is blocked', ...)
test('approve/unapprove/update/delete after start are blocked', ...)
test('update of an approved question is blocked', ...)
test('other setter cannot approve', ...)
```

- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 함수 작성. 공백 정규화: `regexp_replace(trim(x), '\s+', ' ', 'g')`를 근거와 자료 양쪽에 적용하고 `strpos(...) > 0`. 최상급: `body || ' ' || array_to_string(choices,' ') ~ '(가장|최초|최고|제일|최대|최소)'`.
- [ ] **Step 4:** PASS, 커밋.

### Task 5: 응시 시작, 이탈 기록, 제출

**Files:** Create: `supabase/migrations/0004_attempt_fns.sql`, `tests/db/attempt.test.ts`

**Produces:** `qz_start_attempt`, `qz_record_leave`, `qz_submit_attempt`

- [ ] **Step 1: 실패하는 시험 작성**

```ts
test('setter cannot start attempt', ...)
test('cannot start before start time or after end time', ...)
test('cannot start with 4 or 21 approved questions', ...)        // admin으로 approved 강제
test('second start blocked even without submit', ...)
test('concurrent double start: exactly one succeeds', ...)       // Promise.all 두 번
test('question_order holds every approved question once with a permutation of 1..4', ...)
test('submit scores correct answers using original numbering', ...)
test('submit after 300s is late with score 0', ...)              // admin이 started_at을 6분 전으로
test('submit after contest end but within 300s is on time', ...)
test('second submit blocked; concurrent double submit: one succeeds', ...)
test('submit with question not in attempt or choice 5 is blocked', ...)
test('other player cannot submit or record leave on my attempt', ...)
test('record_leave increments until submit, then blocked', ...)
```

- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 함수 작성. 섞기는 `order by random()`과 선택지별 `array_agg(n order by random())`. 제출은 `update ... where id = p_attempt_id and player_id = auth.uid() and submitted_at is null returning`으로 한 번만, 늦음 판단 `now() > started_at + interval '300 seconds'`.
- [ ] **Step 4:** PASS, 커밋.

### Task 6: 읽기 함수, 한국 시각, 오류 문구

**Files:** Create: `supabase/migrations/0005_read_fns.sql`, `tests/db/read.test.ts`, `lib/time.ts`, `lib/rpc.ts`, `lib/safe-next.ts`, `tests/unit/time.test.ts`, `tests/unit/safe-next.test.ts`

**Produces:** 읽기 함수 6개, `parseKstInput`, `formatKst`, `resultFromError`, `safeNext`

- [ ] **Step 1: 실패하는 시험 작성**

```ts
// unit (TZ=UTC로 실행)
expect(parseKstInput('2026-12-15T09:00')?.toISOString()).toBe('2026-12-15T00:00:00.000Z');
expect(parseKstInput('2026-12-15T09:00:30')?.toISOString()).toBe('2026-12-15T00:00:30.000Z');
expect(parseKstInput('2026-12-15T09:00:00+09:00')?.toISOString()).toBe('2026-12-15T00:00:00.000Z');
expect(parseKstInput('12/15 9시')).toBeNull();
expect(safeNext('//evil.com')).toBe('/'); expect(safeNext('/\\evil.com')).toBe('/'); expect(safeNext('/contests/1')).toBe('/contests/1');
// db
test('leaderboard excludes late and unsubmitted, ties share rank (1,1,3), floor seconds', ...)
test('leaderboard works for anon and has no email column', ...)
test('my_result hides correct answers before reveal and shows them after', ...)  // admin이 ends_at을 과거로
test('my_result returns only my own attempt', ...)
test('attempt_view has no correct_choice anywhere in json', ...)                 // JSON.stringify에 'correct' 없음
test('attempt_view of another player is blocked', ...)
test('setter_questions and get_source blocked for non-owner and players', ...)
test('setter_attempts shows leave_count only to owner', ...)
```

- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현. `qz_leaderboard`만 `anon`에도 실행 권한.
- [ ] **Step 4:** PASS(`TZ=UTC npx vitest run tests/unit`), 커밋.

### Task 7: 로그인, 깃허브 로그인, 역할 고르기

**Files:** Create: `lib/supabase/server.ts`, `lib/supabase/browser.ts`, `proxy.ts`, `components/LoginForm.tsx`, `app/actions/auth.ts`, `app/login/page.tsx`, `app/auth/callback/route.ts`, `app/onboarding/page.tsx`, `app/onboarding/actions.ts`

**Consumes:** `safeNext`, `qz_create_profile`. **Produces:** `createClient()`(서버), `getSessionProfile(): Promise<{user, profile} | null>`

- [ ] **Step 1:** @supabase/ssr의 Next.js App Router 설정을 공식 문서로 확인한다(Context7 인증이 안 되어 있으면 Supabase MCP `search_docs`로 확인).
- [ ] **Step 2:** 구현. `LoginForm`: `login-email`, `login-password`, `login-submit`, `login-github`(`signInWithOAuth({provider:'github', options:{redirectTo: <origin>/auth/callback}})`). 로그인 상태면 `logout`. 프로필이 없는 사용자는 `/onboarding`으로 보낸다.
- [ ] **Step 3 [사용자]:** GitHub OAuth 앱 생성(콜백 `https://cwfbxvugmnywyyuggthk.supabase.co/auth/v1/callback`), Supabase Auth에 GitHub 제공자 설정, URL 설정에 배포 주소와 `http://localhost:3000` 추가.
- [ ] **Step 4:** 로컬에서 시험 계정으로 로그인, 로그아웃, 깃허브 단추가 github.com으로 가는지 Playwright MCP로 확인. 커밋, 푸시, 배포 주소에서도 확인.

### Task 8: 첫 화면과 대회 개최

**Files:** Create: `app/page.tsx`, `app/contests/new/page.tsx`, `app/contests/new/actions.ts`, `components/ResultBox.tsx`, `tests/e2e/home.spec.ts`, `playwright.config.ts`

**Consumes:** `parseKstInput`, `resultFromError`, `qz_create_contest`

- [ ] **Step 1: 실패하는 시험 작성**

```ts
test('home lists all 50+ contests without paging', ...)  // admin으로 51개 만든 뒤 contest-link 개수 >= 51, '더 보기' 없음
test('setter creates contest with KST datetime-local input', ...)  // 화면 시각 = 넣은 시각
test('creating contest with start in the past shows 막힘', ...)
```

- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현. 목록은 시작 시각 내림차순, 상태 글(시작 전, 진행 중, 끝남). `contest-new`는 출제자에게만. 대회 개최 칸: `contest-title`, `contest-starts`(`datetime-local`), `contest-ends`, `source-text`(선택), `contest-save`. 성공하면 대회 화면으로 이동.
- [ ] **Step 4:** PASS, 커밋.

### Task 9: 대회 화면, 출제자 영역

**Files:** Create: `app/contests/[id]/page.tsx`, `app/contests/[id]/actions.ts`, `components/setter/{SourceForm,QuestionForm,DraftCard,AttemptList}.tsx`, `components/Leaderboard.tsx`, `tests/e2e/setter.spec.ts`

**Consumes:** Task 3, 4, 6 함수.

- [ ] **Step 1: 실패하는 시험 작성**

```ts
test('setter saves source, adds question, approves it via the card that shows its body', ...)
test('approve of rule-breaking draft shows 막힘 and question stays draft', ...)
test('approved question has no question-approve', ...)
test('after start, question form and approve buttons are hidden', ...)
test('non-owner setter and player see no setter controls', ...)
test('anon sees leaderboard rows on contest page', ...)
```

- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현. 초안 카드: 본문 글자, 선택지, 정답 번호, 판단 기준, 근거, 출처, `question-approve`, 수정(폼에 채움), 삭제. 승인 취소 단추의 표지는 `question-unapprove`(공고 목록 밖 이름이라 표지 점검 ②에 나오지만 허용됨). 응시 목록은 대회 화면 안에 두고 `leave-count`. 순위표: `leaderboard-row` 안 `rank`, `name`, `score`, `elapsed`.
- [ ] **Step 4:** PASS, 커밋.

### Task 10: AI 초안

**Files:** Create: `lib/ai.ts`, `tests/unit/ai.test.ts`; Modify: `app/contests/[id]/actions.ts`, `components/setter/SourceForm.tsx`

- [ ] **Step 1: 실패하는 시험 작성**

```ts
test('parseDrafts keeps valid items and drops ones with 3 choices or bad correct', ...)
test('parseDrafts accepts JSON wrapped in ```json fences', ...)
test('generateDrafts throws when API key missing', ...)
test('generateDrafts throws on HTTP 500 and on timeout', ...)   // fetchImpl 가짜
```

- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현. 오픈라우터 `POST https://openrouter.ai/api/v1/chat/completions`, 모델은 `OPENROUTER_MODEL`. 액션 `aiDraftAction(contestId)`: `qz_get_source`로 자료를 읽고(주인 확인 겸), 비었거나 2만 자를 넘으면 「실패」, 초안마다 `qz_add_question`(근거 출처는 빈 글). 어떤 실패든 `result` = 「실패: AI 초안을 만들지 못했습니다. 아래 칸에 문항을 직접 넣어 주세요.」
- [ ] **Step 4 [사용자]:** `.env.local`과 Vercel에 `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` 넣음.
- [ ] **Step 5:** PASS, 로컬에서 실제 호출 1회 확인, 커밋.

### Task 11: 응시, 이탈 기록, 제출, 내 답안

**Files:** Create: `components/player/{StartAttempt,MyAnswers,AttemptForm}.tsx`, `app/contests/[id]/attempt/page.tsx`, `tests/e2e/player.spec.ts`; Modify: `app/contests/[id]/page.tsx`, `app/contests/[id]/actions.ts`

- [ ] **Step 1: 실패하는 시험 작성**

```ts
test('player starts, sees all questions on one page with 4 answer-choice inside each attempt-question, submits → result starts with 제출', ...)
test('reload resumes the same attempt with the same order', ...)
test('contest page shows no start-attempt after starting; shows a resume link instead', ...)
test('leaving the tab increments leave count shown to player and in setter leave-count', ...)
test('after 300s (admin moves started_at back) attempt page still shows questions; submit → result starts with 지각', ...)
test('my-answer-row has no 정답/오답/맞음/틀림/✓ before reveal; correct-choice appears after reveal', ...)
test('late attempt is not on leaderboard', ...)
```

- [ ] **Step 2:** FAIL 확인
- [ ] **Step 3:** 구현. `start-attempt`는 응시 기록이 없고 진행 중일 때만(아니면 숨김). 응시 화면은 `qz_attempt_view`로 그리고, 고른 답은 `sessionStorage['attempt:'+id]`. 남은 시간은 `deadline - server_now` 기준으로 셈. 이탈은 `visibilitychange`(hidden)와 `blur`, 돌아올 때까지 1회. 제출 결과: 「제출: N점」 또는 「지각: 0점」. 내 답안 영역은 대회 화면에 둔다(`my-answers`, `my-score`, `my-answer-row`, `my-choice`, `correct-choice`).
- [ ] **Step 4:** PASS, 커밋, 푸시.

### Task 12: 채점용 계정, 문서, 에이전트와 스킬

**Files:** Create: `scripts/seed-grading-accounts.mjs`, `scripts/grading-accounts.example.json`, `README.md`, `.claude/commands/check-testids.md`, `.claude/agents/security-reviewer.md`, `.claude/skills/rls-audit/SKILL.md`; Modify: `.gitignore`(`scripts/grading-accounts.json`)

- [ ] **Step 1:** 스크립트: `scripts/grading-accounts.json`(커밋 안 함)에서 이메일, 비밀번호, 표시 이름, 역할을 읽어 `auth.admin.createUser({email_confirm: true})` 후 `qz_profiles` upsert. 이미 있으면 비밀번호와 프로필만 맞춤.
- [ ] **Step 2 [사용자]:** e-class 쪽지의 비밀번호를 `scripts/grading-accounts.json`에 넣고 `node scripts/seed-grading-accounts.mjs` 실행.
- [ ] **Step 3:** 5개 계정으로 배포 앱 로그인 확인(Playwright MCP). 비밀번호는 사용자가 직접 넣거나, 사용자가 허락한 경우에만 로컬 파일에서 읽어 시험한다.
- [ ] **Step 4:** README: 앱 주소, 역할별 쓰는 법 3줄, 접근 제한 방식(두 가지 함께), 더한 테이블과 열(`qz_contest_sources`, `qz_questions`의 criterion, evidence, evidence_source, `qz_attempts`의 is_late, leave_count, question_order).
- [ ] **Step 5:** `security-reviewer` 에이전트(RLS, 함수, 서버 액션의 허점 찾기, 지적마다 재현 명령 제시), `rls-audit` 스킬(Supabase MCP로 권한과 정책 나열, DESIGN 3.3 표와 비교), `check-testids` 명령(공고 2.6.11 점검 코드를 Playwright로 화면마다 실행).
- [ ] **Step 6:** 커밋, 푸시.

### Task 13: 배포 앱 전체 점검과 마감 준비

**Files:** Create: `tests/e2e/grading-flow.spec.ts`, `db/schema.sql`

- [ ] **Step 1:** `grading-flow.spec.ts`: 공고 채점 순서 그대로(출제자1 로그인 → 대회 개최(1~2분 뒤 시작, 6분) → 자료 → 문항 5개 저장, 승인 → 시작 대기 → 응시자1 제출 → 내 답안 → 순위표 → 외부인 순위표 → 응시자2 지각 제출). `BASE_URL`을 배포 주소로 실행.
- [ ] **Step 2:** DB 시험 전체를 다시 실행하고, 배포 앱 주소로 허점 시험(남의 답안 읽기, 시작 뒤 수정, 점수 바꾸기)을 직접 요청으로 확인. 출력 원문을 `docs/evidence/`에 남긴다.
- [ ] **Step 3:** `security-reviewer` 에이전트와 `rls-audit` 스킬 실행. 지적은 직접 재현한 뒤에만 고친다. 재현되면 고치기 전 상태를 먼저 커밋.
- [ ] **Step 4:** Supabase MCP로 현재 테이블, 제약, 정책, 함수를 SQL로 내보내 `db/schema.sql` 커밋.
- [ ] **Step 5:** 마감 점검표(공고 4.1): `git status` 깨끗, `git tag final`, `git push origin main --tags`, `git clone . ../제출용`, zip, `.git/HEAD` 확인. 이 단계는 사용자가 마감 직전에 실행한다.
