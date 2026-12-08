<!-- 2026-12-08 00:42 KST -->

<!--
보고서 초안(클로드 작성). 제출 전에 사람이 확인하고 고칠 것.
- 【직접】 표시: 학생이 직접 쓰거나 캡처해 넣을 곳
- 보고서 전체 형식은 「보고서 작성 지침」(공고 3.3절 1번)을 따라야 한다. 이 초안은 그 지침을 읽지 않고 공고 3.3절 항목 순서로만 썼다. 지침의 표지, 목차, 번호 매기기, 표와 그림 제목 규칙에 맞춰 다시 다듬어야 한다.
- 꾸민 사례는 사례마다 10점 감점(공고 3.2절 8번). 아래 사례는 모두 이 저장소의 커밋과 대화 기록에 실제로 남아 있는 것만 적었다. 사례를 더할 때도 실제 증거가 있는 것만 넣는다.
- 저장소에 둘 최종본은 report/ 아래 PDF(학번_보고서.pdf). 학번은 끝 4자리만 적어도 된다(공고 4.1절 5번).
-->

# 공정한 온라인 퀴즈 대회 웹 앱 개발 보고서

- 과목: 【직접】
- 학번: 1939(끝 4자리)
- 성명: 박윤진
- 제출일: 2026-12-14
- 배포 주소: https://quiz-contest-sage.vercel.app/
- 저장소: https://github.com/vhsy1901750-ai/quiz-contest (마감 판: 태그 `final`)

---

## 1. 서론: 이 과제가 확인하려는 것

【직접: 아래는 공고 1.2절과 3.3절에서 뽑은 뼈대. 자기 말로 다시 쓴다】

- 클로드로 만든 웹 앱이 규칙(공고 2장)을 화면뿐 아니라 서버와 DB에서도 지키는지 확인하는 과제다.
- 공정한 대회를 해치는 두 가지, 대회 중 검색과 앱 허점을 이용한 조작을 다룬다. 검색은 웹 앱이 막을 수 없으므로 제한 시간, 순서 섞기, 화면 이탈 기록으로 기회를 줄이고, 조작은 서버와 DB가 막는다.
- 가장 중요하게 보는 것은 클로드가 만든 결과를 그대로 믿지 않고 직접 확인했는지다. 클로드는 하지 않은 확인을 「확인했다」고 하거나, 규칙을 어기는 코드를 만들고도 「막았다」고 할 수 있다.

## 2. 개발 절차와 단계별 문서

| 단계 | 문서 | 커밋 | 시각(KST) |
|---|---|---|---|
| 공고 원문 넣기(클로드에게 읽힘) | `docs/기말 과제 공고 261126.md`, `docs/기말 과제 공고 261204.pdf` | `2b2afa3` | 12-07 01:45 |
| 요구사항 | `docs/PRD.md`(규칙 R-01~R-35) | `fefef2a` | 12-07 02:06 |
| 설계 | `docs/DESIGN.md` | `da6ddfd` | 12-07 02:06 |
| 구현 계획 | `docs/PLAN.md`(작업 13개) | `07b4cf6` | 12-07 02:34 |
| 시험 계획 | `docs/TEST-PLAN.md` | `369d82f` | 12-07 02:34 |
| 구현(작업마다 시험을 먼저 쓰고 실패 확인 뒤 구현) | `supabase/migrations/0001~0006.sql`, `app/`, `components/`, `lib/` | `f7e2228` ~ `85a4001` | 12-07 02:40 ~ 12-08 00:13 |
| 보안 리뷰 반영 | `supabase/migrations/0006_review_fixes.sql` | `d320b72` | 12-07 23:41 |
| DB 정의 내보내기 | `db/schema.sql` | `fe4ce8a` | 12-07 23:49 |

- 기타 필수 파일: `CLAUDE.md`, `README.md`, 커스텀 명령어 `.claude/commands/check-testids.md`, 서브에이전트 `.claude/agents/security-reviewer.md`, 스킬 `.claude/skills/rls-audit/SKILL.md`
- 접근 제한 방식: 강의 7장 방식과 8장 방식을 함께 썼다(README.md, DESIGN.md 1장). 사용자가 직접 결정했다. 근거는 publishable 키를 제출하므로 채점 프로그램이 화면을 거치지 않고 DB에 직접 요청할 수 있다는 점이다.

## 3. 앱 화면의 구성

【직접: 화면마다 build-sha가 보이는 캡처를 넣는다】

| 화면 | 주소 | 누가 | 하는 일 | 되돌아가기 |
|---|---|---|---|---|
| 첫 화면 | `/` | 모두 | 로그인(이메일, 깃허브), 대회 목록 전체(시작 전, 진행 중, 끝남), 출제자는 「대회 열기」 | - |
| 역할 고르기 | `/onboarding` | 처음 로그인한 사람 | 이름과 역할(출제자, 응시자)을 한 번 정함. 「역할은 한 번 정하면 바꿀 수 없습니다.」 안내 | 정하면 첫 화면으로 |
| 대회 열기 | `/contests/new` | 출제자 | 이름, 시작, 종료(한국 시각), 자료 | 「← 대회 목록」 |
| 대회 화면 | `/contests/[id]` | 모두 | 대회 정보, 순위표. 주인 출제자: 자료, AI 초안, 문항 넣기, 초안 카드 승인, 응시 목록(화면 이탈 횟수). 응시자: 응시 시작, 이어 풀기, 내 답안 | 「← 대회 목록」 |
| 응시 화면 | `/contests/[id]/attempt` | 응시자 | 문항 전체를 한 화면에(섞인 순서), 남은 시간, 「응시 화면을 N번 벗어났습니다. 이 횟수는 출제자에게 보입니다.」, 답안 제출 | 「← 대회 화면」, 제출 뒤 「대회 화면에서 내 답안과 순위표 보기」 |

- 사용 순서: 출제자가 대회를 열고 자료와 문항을 넣어 5~20개 승인 → 시작 시각에 응시자가 응시 시작 → 5분 안에 제출 → 내 답안에서 점수 확인 → 정답 공개 시각(종료 + 5분) 뒤 정답 확인 → 누구나 순위표 확인
- 안내 문구: 금지된 동작은 단추를 숨기거나, 눌렀을 때 result에 「막힘: 까닭」을 보인다. 제한 시간이 지나면 「제한 시간 5분이 지났습니다. 지금 내면 지각으로 기록되고 0점입니다.」

## 4. DB 설계

【직접: 아래 mermaid 그림을 이미지로 바꿔 넣는다(예: mermaid.live에서 내보내기)】

```mermaid
erDiagram
  auth_users ||--|| qz_profiles : "user_id"
  qz_profiles ||--o{ qz_contests : "setter_id(출제자)"
  qz_profiles ||--o{ qz_attempts : "player_id(응시자)"
  qz_contests ||--|| qz_contest_sources : "contest_id(자료)"
  qz_contests ||--o{ qz_questions : "contest_id"
  qz_contests ||--o{ qz_attempts : "contest_id"
  qz_attempts ||--o{ qz_responses : "attempt_id"
  qz_questions ||--o{ qz_responses : "question_id"

  qz_profiles { uuid user_id PK text display_name text role }
  qz_contests { uuid id PK uuid setter_id FK text title timestamptz starts_at timestamptz ends_at }
  qz_contest_sources { uuid contest_id PK text source_text }
  qz_questions { uuid id PK uuid contest_id FK text body text_array choices int correct_choice bool approved text criterion text evidence text evidence_source }
  qz_attempts { uuid id PK uuid contest_id FK uuid player_id FK timestamptz started_at timestamptz submitted_at int score bool is_late int leave_count jsonb question_order }
  qz_responses { uuid attempt_id PK uuid question_id PK int choice }
```

- 공고 2.7.3의 테이블과 열 이름은 그대로 두고 더하기만 했다(README.md에 명시).
- `qz_contest_sources`를 따로 둔 까닭: 자료에는 답이 들어 있다. 누구나 읽는 `qz_contests`에 두면 응시자가 대회 전에 자료를 읽을 수 있다.
- `qz_attempts.question_order`: 응시를 시작할 때 문항 순서와 문항별 선택지 순서를 한 번 섞어 저장한다. 새로 고침해도 같은 순서가 나온다.
- 제약: 대회 길이 6분~24시간, 선택지 4개, 정답 1~4, `unique(contest_id, player_id)`(한 번만 응시)
- 접근 제한: 모든 `qz_` 테이블에 RLS를 켜고 anon, authenticated 권한을 회수했다. 읽기는 대회 목록(누구나), 자기 프로필, 자기 응시, 자기 답안만 허용한다. 모든 쓰기와 민감한 읽기는 security definer 함수 17개로만 한다(`db/schema.sql`).

## 5. 깃허브 로그인 설정 과정

【직접: 단계마다 캡처. Client secret은 가리고 찍는다】

1. GitHub → Settings → Developer settings → OAuth Apps → New OAuth App
   - Homepage URL: `https://quiz-contest-sage.vercel.app`
   - Authorization callback URL: `https://cwfbxvugmnywyyuggthk.supabase.co/auth/v1/callback`
2. Client ID, Client secret을 Supabase → Authentication → Sign In / Providers → GitHub에 넣고 켬
3. Supabase → Authentication → URL Configuration: Site URL과 Redirect URLs(`https://quiz-contest-sage.vercel.app/**`, `http://localhost:3000/**`)
4. 앱: `login-github` 단추가 `signInWithOAuth({ provider: 'github', redirectTo: <origin>/auth/callback })`를 부르고, `/auth/callback`이 code를 세션으로 바꾼 뒤 같은 사이트 안으로만 보낸다(`lib/safe-next.ts`).
5. 확인: 배포 앱에서 깃허브 단추를 누르면 github.com 인증 화면으로 가는 것을 Playwright 시험으로 확인했다(`tests/e2e/auth.spec.ts`, 배포 앱 7개 통과).

【직접: 깃허브 계정으로 실제 로그인해 앱을 쓴 화면(공고 3.3절 7번). 처음 로그인하면 역할 고르기 화면이 나온다】

## 6. MCP를 쓴 대화 화면(공고 3.3절 4번)

| 요구 | 어디에 있는지 | 캡처 |
|---|---|---|
| Playwright MCP로 배포 앱의 기능을 시험한 대화 화면 | 별도 세션(Playwright MCP 연결 뒤). `.mcp.json` 커밋 `0bcbe39` | 【직접: 그 세션 이름과 시각, `Run Playwright code` 호출과 결과가 보이는 화면】 |
| Supabase MCP로 테이블과 접근 설정(RLS 정책, 테이블 권한)을 확인한 대화 화면 | 이 세션, 2026-12-08 00:4x, `rls-audit` 스킬 실행(정책, 테이블 권한, 함수 실행 권한 쿼리와 get_advisors) | 【직접】 |
| 클로드에게 시켜 Supabase MCP로 접근 설정을 바꾼 대화 화면 | 이 세션, 2026-12-07 23:40쯤, `apply_migration` 0006_review_fixes(자료 저장, 승인 함수의 규칙 강화) | 【직접】 |

## 7. 서브에이전트와 스킬

### 7.1 구별해 쓴 원칙

- **서브에이전트**(`.claude/agents/security-reviewer.md`): 코드를 만든 클로드와 다른, 새 맥락에서 독립적으로 봐야 하는 일에 썼다. 만든 사람과 같은 맥락이면 같은 사각지대를 갖기 때문이다. 읽기와 명령 실행만 하고 코드는 고치지 않으며, 지적마다 재현 방법을 내게 했다.
- **스킬**(`.claude/skills/rls-audit/SKILL.md`): 판단보다 절차가 중요한 반복 작업에 썼다. DB 접근 설정을 정해진 쿼리 4개와 보안 점검으로 확인하고 설계 표와 비교한다. 매번 같은 쿼리를 돌려야 결과를 비교할 수 있다.
- **커스텀 명령어**(`.claude/commands/check-testids.md`): 공고 2.6.11 표지 점검 코드를 화면마다 Playwright MCP로 돌리는 절차. 【직접: Playwright MCP 세션에서 `/check-testids`를 실행했으면 그 결과를 적는다. 실행하지 않았으면 실행하지 않았다고 적는다】

### 7.2 각각에 맡긴 일과 결과

**security-reviewer(2026-12-07 23:2x 실행, 이 세션)**
- 맡긴 일: 외부인 키나 다른 사용자 로그인으로 보낼 수 있는 규칙 위반 요청, security definer 권한, 서버 액션 입력 검사, 키 노출, 시각 처리, 동시 요청
- 결과: 높음 0건, 중간 1건, 낮음 2건. 외부인 키로 보낸 직접 요청(테이블 5개, 내부 함수 6개, 로그인 필요 함수 10개)은 모두 401로 막힌 것을 리뷰어가 실제 요청으로 확인했다.
- 받아들였는지와 근거: 세 건 모두 **직접 재현 시험을 돌려 실제로 뚫리는 것을 확인한 뒤** 받아들였다(8장 사례 1~3). #3의 「대회를 끝없이 열어 목록을 채우기」는 고치지 않았다. 까닭: 공고가 대회 목록에 개수 제한을 두지 말라고 했고(2.6.1, 12/04), 출제자만 대회를 열 수 있어 남용 범위가 제한된다.

**rls-audit(2026-12-08 00:4x 실행, 이 세션)**
- 결과: RLS 6개 테이블 모두 켜짐, 정책 4개, anon 실행 가능 함수는 `qz_leaderboard`뿐, 내부 도우미 `qz__*` 6개는 누구도 실행 불가, 모든 함수 `search_path=""`. 설계(DESIGN.md 3.3)와 같다.
- 보안 점검 경고 가운데 함수 실행 경고 18건은 설계상 의도한 것이다(함수 안에서 로그인, 역할, 주인 여부를 직접 검사). 「유출된 비밀번호 방지 꺼짐」은 9장의 해결하지 못한 문제에 적었다.

## 8. 클로드의 결과가 실제와 다른 곳

【직접: 각 사례의 가.에 대화 화면 캡처와 그 세션 이름, 시각을 넣는다. 아래 시각은 이 세션의 도구 출력에 남은 한국 시각이다】

> 주의: 사례 1~3은 학생이 요청한 보안 리뷰에서 **서브에이전트가 찾은** 것이고, 사례 4~5는 **클로드가 시험을 돌리다 스스로 발견**한 것이다. 공고는 「리뷰어 에이전트나 스킬의 지적을 인용한 것만으로는 증거로 인정하지 않는다」고 하므로, 사례마다 직접 실행한 출력 원문(나.)을 함께 붙였다. 【직접: 학생이 스스로 찾은 사례가 있으면 그것을 맨 앞에 둔다】

### 사례 A(학생이 직접 찾음). 대회 저장이 막히면 입력한 값이 모두 지워짐

- 틀린 곳: `app/contests/new/ContestForm.tsx`(`<form action>`으로 제출), `components/setter/SetterPanel.tsx`의 문항 넣기 양식(같은 방식). React 19는 `<form action>` 제출이 끝나면 입력 칸을 비운다.
- 발견: 대회 길이를 6분보다 짧게 넣고 저장하자 「막힘」과 함께 이름, 시각, 자료가 모두 지워짐(2026-12-08 23:5x, 배포 앱)
- 가. 커밋 `3597eac`(대회 열기 양식을 만든 판). 【직접: 발견한 대화 화면 캡처, 세션 이름과 시각】
- 나. 【직접】 배포 앱 캡처 2장(저장 전: 「제주」, 11:55~11:57, 자료 입력 / 저장 후: 막힘, 칸 모두 빔. 둘 다 build-sha `9b668bf`). 재현 시험 실패 출력 `docs/evidence/user-found-ab-before.txt`(`git log -1` = `14ddaca`, `Expected: "제주" Received: ""`)
- 다. 고친 커밋 `b8a59e3`(onSubmit으로 바꿈). 고친 뒤 배포 앱 시험 통과 `docs/evidence/user-found-ab-after.txt`, 고친 뒤 화면 `report/images/case-a-after-*.png`

### 사례 B(학생이 직접 찾음). 승인이 막혀도 아무 반응이 없는 것처럼 보임

- 틀린 곳: `components/setter/SetterPanel.tsx` 54행(고치기 전 판). 결과 글(result)이 출제자 영역 맨 위에만 있어, 아래쪽 초안 카드에서 승인을 누르면 「막힘」 글이 화면 밖에 뜸
- 발견: 근거의 출처를 비운 초안을 승인하자 변화가 없어 보임(2026-12-08 23:0x, 배포 앱). DB 조회로 출처가 비어 승인이 막혔음을 확인
- 가. 커밋 `29d8a36`(출제자 영역을 만든 판). 【직접: 대화 화면 캡처, 세션 이름과 시각】
- 나. 캡처모음 26번째(승인 눌러도 변화 없음, build-sha `9b668bf`), `report/images/case-b-before-*.png`(로컬, 커밋 `9b668bf`), 재현 시험 실패 출력 `docs/evidence/user-found-ab-before.txt`(`viewport ratio 0`)
- 다. 고친 커밋 `b8a59e3`(결과 글을 화면 위쪽에 고정). 고친 뒤 화면 `report/images/case-b-after-card-view.png`

### 사례 1. 승인한 뒤 자료를 바꾸면 근거가 자료에 없는 승인 문항이 남음

- 틀린 곳: `supabase/migrations/0002_setter_fns.sql` 136행 `qz_save_source`(자료 저장 때 승인 문항의 근거를 다시 검사하지 않음)
- 가. 클로드가 틀렸다는 증거
  - 커밋: `0d4722d`(이 함수를 만든 판)
  - 규칙을 알린 곳: 커밋 `2b2afa3`의 공고 2.5절 3번 「모든 문항은 출제자가 준 자료에서 그대로 따온 근거 문장(`question-evidence`)을 가져야 하며, 이 근거 문장이 자료에 없으면 승인할 수 없음」 불릿(12-07 01:45, 틀린 판보다 앞섬)
- 나. 직접 확인한 증거: `docs/evidence/review-findings-before.txt`(커밋 `ab5e3fb`). 같은 출력 안에 `git log -1 --oneline` = `0126bce`(고치기 전 판)와, 시험 `review #1: saving a source that drops an approved question evidence is blocked`가 「막혀야 하는데 성공함」으로 실패한 원문이 있다.
- 다. 고친 증거: 커밋 `d320b72`(`0006_review_fixes.sql`), 고친 뒤 출력 `docs/evidence/review-findings-after.txt`(5개 통과)

### 사례 2. 보이지 않는 글자로 빈 칸 검사를 피하고, 한두 글자 근거로 승인됨

- 틀린 곳: `supabase/migrations/0003_approve_fns.sql` 22행 `qz__norm`(공백 `\s`만 정리, U+200B 같은 폭 없는 글자는 남김), 43~50행 승인 조건
- 가. 커밋 `8bcdd5f`. 규칙을 알린 곳: 커밋 `2b2afa3`의 공고 2.5절 3번 「최상급 표현이 든 문항은 판단 기준을 기준 칸에 적어야 함」, 「근거의 출처 칸을 채워야 함」 불릿
- 나. `docs/evidence/review-findings-before.txt`의 `review #2: zero-width characters do not count as filled criterion or evidence_source`, `review #2: evidence shorter than 5 characters is blocked` 실패 원문(`git log -1` = `0126bce`)
- 다. 커밋 `d320b72`

### 사례 3. 대회당 문항 수 제한이 없어 AI 초안 호출을 남용할 수 있음

- 틀린 곳: `supabase/migrations/0002_setter_fns.sql` 151행 `qz_add_question`, `lib/ai.ts`(응답 길이 제한 없음)
- 어긴 것: 웹 앱이 일반적으로 지켜야 할 보안 수칙(자원 남용 방지). 2장 규칙 위반이 아니므로 규칙을 알린 곳은 적지 않는다.
- 가. 커밋 `0d4722d`
- 나. `docs/evidence/review-findings-before.txt`의 `review #3: a contest holds at most 100 questions` 실패 원문
- 다. 커밋 `d320b72`(대회당 100개, `max_tokens` 3000)

### 사례 4. 클로드가 만든 DB 시험이 Supabase 로그인 횟수 제한에 걸려 실패함

- 틀린 곳: `tests/db/attempt.test.ts`, `tests/db/read.test.ts`(커밋 `60868a9`의 판. 시험마다 새 사용자를 만들고 로그인시킴)
- 실제와 다른 점: 클로드가 만든 시험이 실제 Supabase Auth의 동작(IP당 로그인 횟수 제한)과 맞지 않아, 앱이 아니라 시험이 실패했다.
- 가. 【직접: 이 세션 12-07 21:5x쯤의 대화 화면 캡처, 세션 이름과 시각】, 커밋 `60868a9`
- 나. 대화 기록 안의 도구 출력: `AuthApiError: Request rate limit reached`(signInWithPassword), 결과 「11 failed」 등. 【직접: 세션 이름과 시각을 적는다】
- 다. 커밋 `f7adc0b`(파일마다 사용자를 재사용). 같은 시기에 Supabase 로그인 한도를 5분에 300으로 올렸다(채점 프로그램이 한 IP에서 여러 번 로그인하므로).

### 사례 5. 클로드가 만든 화면 시험이 실제 화면과 맞지 않아 실패함

【직접: 사소하면 하나로 묶거나 빼도 된다】
- (가) `tests/e2e/auth.spec.ts`: `getByRole('alert')`가 Next.js 기본 경로 알림 요소까지 잡아 두 개가 됨(strict mode violation). 12-07 22:3x. 고친 판은 커밋 `85533a3`에 포함
- (나) `tests/e2e/home.spec.ts`: 「목록 시험 1」이 「목록 시험 10~19」까지 걸림(받은 값 11개). 12-07 22:4x. 커밋 `3597eac`에 포함
- (다) `tests/e2e/grading-flow.spec.ts`: 대회 열기 링크를 누른 뒤 새 화면이 뜨기 전에 표지를 검사해 실패(「대회 열기: contest-title」). 12-07 23:32, 같은 출력에 `git: e322ce1`. 커밋 `9a2f97a`에 포함
- 주의: 이 세 건은 고치기 전 판을 따로 커밋하지 않았다. 나.는 대화 기록 안의 도구 출력(세션 이름과 시각)으로만 보일 수 있다.

## 9. 본문: 문제 해결과 해결하지 못한 문제

### 9.1 해결한 문제: 배포 앱 전체가 500 오류를 냄

【직접: 이 부분은 학생이 Playwright MCP 세션에서 발견한 것이므로 자기 말로 쓴다】
- 발견: Playwright MCP 세션에서 배포 앱 요청이 `favicon.ico`(200) 말고 모두 500임을 확인했다(12-08 00:0x쯤).
- 원인 확인: 마지막으로 정상이던 판(`e322ce1`, 12-07 23:47 실시간 점검 통과) 이후 바뀐 앱 코드는 `lib/ai.ts` 한 줄뿐이었다. 같은 코드를 로컬에서 운영 빌드로 띄우면 200이었다. Vercel 환경 변수를 보니 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`가 빠져 있었다(오픈라우터 키를 넣는 동안 빠짐). 모든 요청이 거치는 `proxy.ts`가 이 값 없이 Supabase 클라이언트를 만들다 실패한 것이다.
- 해결: 두 변수를 다시 넣고 다시 배포했다. 첫 화면과 로그인이 200으로 돌아왔고, 배포 앱 화면 시험 29개가 통과했다(build-sha `85a4001`).

### 9.2 해결하지 못한 문제

| 문제 | 원인 |
|---|---|
| AI 초안이 배포 앱에서 만들어지지 않음(「실패 … (원인: 요청 한도 초과(429))」) | 오픈라우터 잔액이 $0이라 무료 모델(`google/gemma-4-31b-it:free`)만 쓸 수 있고, 무료 모델의 요청 한도에 걸린다. 실패 원인을 화면에 보이도록 고친 뒤(`85a4001`) 확인했다. 충전하지 않기로 결정했다. 실패해도 「실패」와 손 입력 안내가 나와 기본 기능 ⑧은 만족한다. |
| Supabase 「유출된 비밀번호 방지」 꺼짐(보안 점검 경고) | 설정을 바꾸지 않았다. 무료 요금제에서 켤 수 있는지는 확인하지 못했다. |
| 대회를 끝없이 열 수 있음(사례 3의 일부) | 공고가 대회 목록 개수 제한을 금지하고(2.6.1), 출제자 계정이 필요해 고치지 않았다. |
| 【직접: 그 밖에 남은 문제】 | 【직접: 원인. 모르면 「확인하지 못함」】 |

### 9.3 확인한 것(주요 결과)

- 단위 시험 23개, DB 시험 68개(publishable 키와 시험 계정으로 직접 요청), 화면 시험 29개: 모두 통과
- 배포 앱에서 공고 채점 순서 그대로 실시간 점검(14.1분) 통과: `docs/evidence/grading-flow-deploy.txt`
- 비밀 키 노출 점검(git 기록 전체, 배포 앱 JS 10개): 0건, `docs/evidence/secret-scan.txt`

## 10. 결론

【직접: 본문의 사건(보안 리뷰 지적 재현, 500 오류 원인 찾기, 시험이 실제와 달랐던 일 등)과 연결해 배운 점, 느낀 점, 다짐한 점을 자기 말로 쓴다. 이 부분은 클로드가 대신 쓰지 않는다】

- 배운 점:
- 느낀 점:
- 다짐한 점:
