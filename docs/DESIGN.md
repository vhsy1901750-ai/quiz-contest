<!-- 2026-12-07 01:55 KST -->

# 설계: 공정한 온라인 퀴즈 대회 웹 앱

- 요구사항: `docs/PRD.md`(R-01~R-35), 원문은 `docs/` 아래의 공고 파일
- 접근 제한 방식: **강의 7장 방식과 8장 방식을 함께 쓴다**(2026-12-07 사용자 결정)

## 1. 접근 방식 비교와 결정

| 방식 | 내용 | 결정 |
|---|---|---|
| A. 둘 다 | DB 규칙(RLS, 권한, DB 함수)이 모든 규칙을 지키고, Next.js 서버는 로그인한 사용자 자격으로만 DB를 부른다. | **채택** |
| B. 7장 방식만 | 서버만 secret 키로 DB에 접근하고 규칙은 서버 코드에 둔다. | 서버 코드에 구멍이 하나만 생겨도 그대로 뚫린다. secret 키를 Vercel에 둬야 한다. |
| C. 8장 방식만 | 브라우저가 DB를 직접 부르고 RLS만으로 지킨다. | 시간 제한, 채점, 섞기 같은 상태 변경을 RLS 정책만으로 쓰기 어렵다. |

- 채택 이유: e-class에 publishable 키를 제출하므로, 채점 프로그램이 화면을 거치지 않고 DB에 직접 요청할 수 있다고 가정한다(PRD R-30). 그래서 **규칙은 DB에 한 번만 두고**, 화면과 직접 요청이 같은 규칙을 거치게 한다.

## 2. 구조

```
브라우저 ──(쿠키 세션)──> Next.js 서버(Vercel)
                           ├─ 서버 컴포넌트: 화면에 필요한 데이터만 읽어 그림(7장 방식)
                           ├─ 서버 액션: 입력 검증, 한국 시각 해석, DB 함수 호출
                           └─ AI 초안: 오픈라우터 호출(키는 서버 환경 변수)
                                   │ publishable 키 + 사용자 JWT
                                   ▼
                         Supabase Postgres
                           ├─ RLS + 테이블 권한: 직접 읽기와 쓰기를 기본 차단(8장 방식)
                           └─ DB 함수(security definer): 모든 쓰기와 민감한 읽기, 서버 시각 now() 기준
```

- Next.js 서버도 **사용자 JWT로만** DB를 부른다. Vercel에는 secret 키를 두지 않는다(R-32).
- secret 키는 채점용 계정을 만드는 로컬 스크립트에서만 쓴다(`.env.local`, 커밋하지 않음).
- 시간 판단은 모두 DB의 `now()`로 한다(R-18). 브라우저 시계는 남은 시간 표시에만 쓴다.

## 3. DB 구조

공고 2.7.3의 테이블과 열 이름은 그대로 두고, 필요한 열과 테이블만 더한다(README에 적음).

### 3.1 테이블

| 테이블 | 열(굵은 글씨는 공고 필수) | 비고 |
|---|---|---|
| `qz_profiles` | **user_id**(PK, auth.users 참조), **display_name**, **role**(`setter`/`player`), created_at | 역할 변경 불가 |
| `qz_contests` | **id**, **setter_id**, **title**, **starts_at**, **ends_at**, created_at | 길이 6분~24시간 제약 |
| `qz_contest_sources` (추가) | contest_id(PK, FK), source_text, updated_at | 자료에는 답이 들어 있어 대회 테이블과 분리(R-33) |
| `qz_questions` | **id**, **contest_id**, **body**, **choices**(text[] 4개), **correct_choice**(1~4), **approved**, criterion, evidence, evidence_source, created_at | 클라이언트 직접 읽기 전면 차단 |
| `qz_attempts` | **id**, **contest_id**, **player_id**, **started_at**, **submitted_at**, **score**, is_late, leave_count, question_order(jsonb) | `unique(contest_id, player_id)` |
| `qz_responses` | **attempt_id**, **question_id**, **choice**(1~4, 섞기 전 번호) | PK(attempt_id, question_id) |

- `question_order`: `[{"question_id": "...", "choice_order": [3,1,4,2]}, ...]`. 응시를 시작할 때 DB 함수가 한 번 섞어 저장한다. 새로 고침해도 같은 순서가 나온다(R-16, R-17).
- 상수: 제한 시간 5분, 정답 공개 시각 = `ends_at + 5분`. DB 함수 안에만 둔다.

### 3.2 관계

```
auth.users 1─1 qz_profiles 1─n qz_contests 1─1 qz_contest_sources
                     │                 └─1─n qz_questions ─┐
                     └─1─n qz_attempts n─1 qz_contests       │
                              └─1─n qz_responses n─1─────────┘
```

### 3.3 권한과 RLS

Supabase는 새 테이블에 `anon`, `authenticated` 권한을 기본으로 주므로 **명시적으로 회수한다**.

| 테이블 | anon | authenticated | 직접 쓰기 |
|---|---|---|---|
| qz_profiles | 없음 | 자기 행 읽기 | 없음(함수로만 생성) |
| qz_contests | 전체 읽기 | 전체 읽기 | 없음(함수로만) |
| qz_contest_sources | 없음 | 없음 | 없음(함수로만) |
| qz_questions | 없음 | 없음 | 없음(함수로만) |
| qz_attempts | 없음 | 자기 행 읽기 | 없음(함수로만) |
| qz_responses | 없음 | 자기 응시의 행 읽기 | 없음(함수로만) |

- 모든 `qz_` 테이블에 RLS를 켠다. 위 표에 없는 동작은 권한 회수와 정책 없음으로 이중 차단한다.
- DB 함수는 기본으로 `public`에 실행 권한이 있으므로 회수하고 필요한 역할에만 준다.

### 3.4 DB 함수

모두 `security definer`, `set search_path = ''`. 함수 첫머리에서 `auth.uid()`와 `qz_profiles.role`을 확인한다. 규칙 위반은 `raise exception '막힘: <까닭>'`으로 알리고, 화면은 이 글을 `result`에 그대로 보인다(R-29).

| 함수 | 호출 가능 | 하는 일과 막는 것 |
|---|---|---|
| `qz_create_profile(display_name, role)` | authenticated | 프로필이 없을 때만 생성. 있으면 막힘(R-02, R-03) |
| `qz_create_contest(title, starts_at, ends_at, source_text)` | 출제자 | 시작 > now(), 길이 6분~24시간(R-05) |
| `qz_save_source(contest_id, source_text)` | 대회 주인 | 시작 전만(R-07) |
| `qz_add_question(contest_id, body, choices, correct_choice, criterion, evidence, evidence_source)` | 대회 주인 | 시작 전만, 선택지 4개, 정답 1~4, 초안으로 저장(R-09, R-10) |
| `qz_update_question(question_id, ...)` | 대회 주인 | 시작 전, 초안만 |
| `qz_delete_question(question_id)` | 대회 주인 | 시작 전만 |
| `qz_approve_question(question_id)` | 대회 주인 | 시작 전, 승인 조건 4가지(R-11), 승인 문항 20개 초과 막음 |
| `qz_unapprove_question(question_id)` | 대회 주인 | 시작 전만 |
| `qz_start_attempt(contest_id)` | 응시자 | 진행 중, 승인 5~20개, 응시 기록 없음. 섞은 순서 저장(R-04, R-14, R-15, R-17) |
| `qz_record_leave(attempt_id)` | 응시 주인 | 내기 전만 1 증가(R-22) |
| `qz_submit_attempt(attempt_id, answers jsonb)` | 응시 주인 | 한 번만. 지각이면 0점, 아니면 채점(R-19~R-21, R-23) |
| `qz_setter_questions(contest_id)` | 대회 주인 | 정답, 근거 포함 문항 전체 |
| `qz_get_source(contest_id)` | 대회 주인 | 자료 |
| `qz_attempt_view(attempt_id)` | 응시 주인 | 섞은 순서의 문항과 선택지(정답 없음), 시작 시각, 서버 시각, 이탈 횟수, 제출 여부 |
| `qz_my_result(contest_id)` | 응시자 | 내 점수, 지각 여부, 문항별 내 선택. 정답은 공개 시각 뒤에만(R-25, R-26) |
| `qz_leaderboard(contest_id)` | anon, authenticated | 제한 시간 안 제출만. 순위(rank), 이름, 점수, 풀이 시간(R-27) |
| `qz_setter_attempts(contest_id)` | 대회 주인 | 응시자 이름, 시작, 제출, 지각, 점수, 이탈 횟수(R-22) |

- 승인 조건의 세부(R-11)
  - 최상급 낱말을 본문과 선택지 모두에서 찾는다. 있으면 `criterion`이 공백이 아니어야 한다.
  - `evidence`가 공백이 아니고, 대회 자료에 그대로 들어 있어야 한다(근거와 자료 모두 공백 묶음을 한 칸으로 줄인 뒤 비교. 여러 줄에 걸친 문장을 붙여 넣어도 승인되게 함. 2026-12-07 PLAN 작성 때 구체화).
  - `evidence_source`가 공백이 아니어야 한다.
  - 선택지 4개를 앞뒤 공백을 없앤 뒤 비교해 모두 달라야 한다.
- 순위: `rank() over (order by score desc, elapsed asc)`, `elapsed = floor(extract(epoch from submitted_at - started_at))`. 같은 점수, 같은 초는 같은 순위가 되고 다음 순위는 건너뛴다.
- 동시 요청: 응시 시작은 unique 제약으로, 제출은 `where submitted_at is null` 조건의 update로 한 번만 성공한다.

## 4. 화면

| 경로 | 누가 | 내용 |
|---|---|---|
| `/` | 모두 | 대회 목록 전체(`contest-link`), 로그인 칸 또는 로그아웃, 출제자는 `contest-new` |
| `/login` | 모두 | 첫 화면과 같은 로그인 칸 |
| `/onboarding` | 프로필 없는 로그인 사용자 | 역할과 이름을 한 번 고름. 고른 뒤 다시 오면 첫 화면으로 보냄 |
| `/contests/new` | 출제자 | 대회 이름, 시작, 종료, 자료 → `contest-save` |
| `/contests/[id]` | 모두 | 대회 정보, 순위표. 주인 출제자에게는 자료, AI 초안, 문항 넣기, 초안 카드와 승인, 응시 목록. 응시자에게는 응시 시작, 이어 풀기, 내 답안 |
| `/contests/[id]/attempt` | 응시 주인 | 문항 전체 한 화면, 남은 시간, 이탈 횟수 안내, 제출 |
| `/auth/callback` | - | 깃허브 로그인 복귀. `next`는 `/`로 시작하고 `//`가 아닐 때만 따름(R-35) |

- 모든 화면 아래: `build-sha`(커밋 앞 7자리), `submitter`(「1939 박윤진」)
- 대회 화면의 단추는 상태에 따라 숨긴다. 시작 뒤에는 문항 넣기, 승인, 삭제 단추를 숨기고, 응시한 사람에게는 `start-attempt`를 숨긴다.
- 초안 카드: 본문을 글자로 보이고, 같은 카드 안에 `question-approve`를 둔다(12/04). 승인한 문항에는 `question-approve`를 두지 않는다.
- 응시 화면: 문항마다 `attempt-question` 요소 안에 `answer-choice` 4개. 제한 시간이 지나도 문항과 제출 단추를 그대로 둔다(R-19).
- 화면 이탈: `visibilitychange`(숨김)와 `blur`를 듣되, 돌아올 때까지 한 번만 센다. 「응시 화면을 N번 벗어났습니다. 이 횟수는 출제자에게 보입니다.」
- 내 답안: 공개 전 `my-answer-row` 안에는 「정답」, 「오답」, 「맞음」, 「틀림」, ✓를 쓰지 않는다. 내 선택 칸 이름은 「내 선택」.
- 고른 답은 제출 전까지 브라우저 `sessionStorage`에 둬 새로 고침해도 남게 한다.

## 5. 시각 처리(R-06)

- `datetime-local` 값(`2026-12-15T09:00`, 초 포함 가능)은 `+09:00`을 붙여 해석한다.
- 이미 오프셋이 있는 값(`2026-12-15T09:00:00+09:00`)은 그대로 해석한다.
- 그 밖의 형식은 거절한다. 화면 표시는 `Asia/Seoul`로 한다.
- Vercel 서버의 시간대는 UTC이므로 `new Date('2026-12-15T09:00')`처럼 오프셋 없는 해석을 쓰지 않는다.

## 6. AI 초안(R-13)

- 서버 액션이 대회 주인인지, 시작 전인지 확인한 뒤(DB 함수 `qz_get_source`로 자료를 읽음) 오픈라우터를 부른다.
- 요청: 자료에서 4지선다 문항을 JSON으로. 근거 문장은 자료에서 그대로 따오게 한다. 근거의 출처는 AI가 알 수 없으므로 비워 두고 출제자가 채우게 한다.
- 응답을 검사해 맞는 것만 `qz_add_question`으로 초안 저장. 승인은 반드시 출제자가 따로 한다.
- 실패(키 없음, 시간 초과 20초, HTTP 오류, JSON 오류, 저장할 문항 0개)면 `result`에 「실패: AI 초안을 만들지 못했습니다. 아래 칸에 문항을 직접 넣어 주세요.」
- 자료 길이는 2만 자로 제한한다.

## 7. 로그인과 계정

- Supabase Auth: 깃허브 제공자, 이메일과 비밀번호.
- 채점용 계정 5개는 `scripts/seed-grading-accounts.mjs`가 secret 키로 만든다. 메일 확인을 끝난 상태로 만들고 `qz_profiles`에 역할과 이름을 넣는다. 비밀번호는 커밋하지 않는 로컬 파일에서 읽고, 스크립트는 사용자가 직접 실행한다.
- 첫 깃허브 로그인 사용자는 `/onboarding`에서 역할을 고른다.

## 8. 일반 보안

- secret 키, 오픈라우터 키는 `NEXT_PUBLIC_`을 붙이지 않은 서버 환경 변수로만 둔다. `.env*`는 `.gitignore`.
- 응답 헤더: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- 서버 액션은 입력 길이와 형식을 검사한다. 최종 판단은 DB 함수가 한다.
- 오류 문구에 내부 정보(SQL, 스택)를 담지 않는다. DB 함수의 「막힘: …」 문구만 그대로 보인다.

## 9. 시험 방법(세부는 TEST-PLAN)

- DB 시험: 시험용 계정으로 publishable 키를 써서 테이블 직접 읽기와 쓰기, DB 함수 호출로 규칙 위반을 시도하고 막히는지 확인한다.
- 화면 시험: Playwright로 공고의 채점 순서를 따라 로컬과 배포 앱에서 확인한다.
- 리뷰어 에이전트로 RLS, 함수, 서버 액션을 따로 점검한다. 지적은 직접 실행해 확인한 뒤 받아들인다.

## 10. 내가 정한 것(사용자가 정하지 않은 결정)

- 출제자는 다른 출제자의 대회에도 응시할 수 없다(응시는 응시자 역할만 함).
- 대회 시각 수정 화면은 두지 않는다. 시각을 잘못 넣었으면 대회를 새로 연다. 직접 요청으로 고치는 것도 막는다.
- 대회 삭제, 이름 변경 기능은 없다.
- 자료는 시작 뒤에 고칠 수 없다.
- 승인 문항이 20개를 넘게 되는 승인은 막는다.
- 순위표는 대회 중에도 보인다(공고에 제한이 없고 점수만 보임).
- 정답 공개 시각 뒤에도 응시자는 자기 답안만 본다. 근거 문장과 자료는 공개 뒤에도 출제자만 본다.
- 일부 문항을 비워 두고 내도 접수한다. 빈 문항은 틀린 것으로 센다.
- 한 화면에 `result` 요소는 1개만 두고, 마지막 동작의 결과로 바꾼다(채점 프로그램이 헷갈리지 않게).
- AI 모델은 오픈라우터의 저렴한 범용 모델을 환경 변수 `OPENROUTER_MODEL`로 정한다.

## 11. 보안 리뷰 뒤 더한 규칙(2026-12-07, 마이그레이션 0006)

- 보안 리뷰어 에이전트 지적 3건을 재현 시험으로 확인한 뒤 고쳤다(고치기 전 커밋 `0126bce`, 고친 커밋 `d320b72`, 출력 원문 `docs/evidence/review-findings-*.txt`).
- 자료 저장: 승인한 문항의 근거 문장이 새 자료에 없으면 막는다(승인 뒤 자료를 바꿔 R-11을 피하는 것 방지).
- 정규화: 폭 없는 공백(U+200B 등)은 지우고, 줄바꿈 없는 공백과 전각 공백도 공백으로 본다. 근거 문장은 정규화 뒤 5글자 이상이어야 한다.
- 문항 수: 한 대회에 100개까지. AI 호출은 `max_tokens` 3000으로 제한한다.
