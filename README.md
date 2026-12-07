<!-- 2026-12-07 23:06 KST -->

# 공정한 온라인 퀴즈 대회

- 앱 주소: https://quiz-contest-sage.vercel.app/
- 제출자: 1939 박윤진
- 구성: Next.js 16.5(App Router) + Supabase(Auth, Postgres) + Vercel, AI 초안은 오픈라우터

## 쓰는 법

**출제자**
1. 깃허브로 로그인하고 역할을 「출제자」로 고른 뒤, 첫 화면의 「대회 열기」에서 이름과 시작, 종료 시각(한국 시각)을 넣어 대회를 엽니다.
2. 대회 화면에서 자료를 붙여 넣고(「자료 저장」 또는 「AI로 초안 만들기」), 「문항 넣기」 칸으로 문항을 넣습니다. 모든 문항은 초안으로 저장됩니다.
3. 초안 카드에서 「승인」을 누릅니다(최상급 표현의 판단 기준, 자료에 있는 근거 문장, 근거의 출처, 서로 다른 선택지가 있어야 승인됨). 응시 목록에서 화면 이탈 횟수를 봅니다.

**응시자**
1. 깃허브로 로그인하고 역할을 「응시자」로 고릅니다(역할은 바꿀 수 없음).
2. 진행 중인 대회 화면에서 「응시 시작」을 누르고 5분 안에 「답안 제출」을 누릅니다. 새로 고쳐도 같은 응시를 이어 풉니다.
3. 대회 화면의 「내 답안」에서 점수를 보고, 정답 공개 시각(종료 + 5분) 뒤에 정답을 봅니다.

**외부인**: 로그인 없이 첫 화면의 대회 목록, 대회 화면, 순위표를 볼 수 있습니다.

## AI 초안

- 오픈라우터의 무료 모델(`google/gemma-4-31b-it:free`)을 씁니다. 무료 모델은 요청 한도가 작아, 누르는 때에 따라 「실패: … (원인: 요청 한도 초과(429))」가 나올 수 있습니다.
- 실패하면 result에 「실패」와 원인을 보이고, 「문항 넣기」 칸으로 직접 넣도록 안내합니다(공고 2.5절 2번). AI 호출 코드는 `lib/ai.ts`, `app/contests/[id]/actions.ts`의 `aiDraft`입니다.

## 접근 제한 방식

**2가지 방식을 함께 씀**(강의 7장 방식 + 강의 8장 방식)

- 8장 방식: 모든 `qz_` 테이블에 RLS를 켜고 `anon`, `authenticated` 권한을 회수했습니다. 대회 목록만 누구나 읽고, 프로필, 응시, 답안은 자기 행만 읽습니다. 문항(정답 포함)과 대회 자료는 직접 읽을 수 없습니다.
- 모든 쓰기와 민감한 읽기는 DB 함수(security definer)로만 합니다. 함수가 로그인, 역할, 주인 여부, 시각(`now()`)을 직접 검사하므로, publishable 키로 DB에 직접 요청해도 화면과 같은 규칙이 적용됩니다.
- 7장 방식: Next.js 서버는 로그인한 사용자 자격(publishable 키 + 사용자 세션)으로만 DB를 부르고, 화면에 필요한 데이터만 골라 보냅니다. Vercel에는 secret 키를 두지 않습니다.
- 자세한 설계: `docs/DESIGN.md`, DB 정의: `db/schema.sql`, 마이그레이션: `supabase/migrations/`

## 공고 2.7.3에서 바꾼(더한) DB 구조

공고의 테이블과 열 이름은 모두 그대로 두고, 아래만 더했습니다.

| 테이블 | 더한 것 | 까닭 |
|---|---|---|
| `qz_contest_sources`(새 테이블) | `contest_id`, `source_text`, `updated_at` | 대회 자료에는 답이 들어 있어, 누구나 읽는 `qz_contests`와 나눔 |
| `qz_questions` | `criterion`(판단 기준), `evidence`(근거 문장), `evidence_source`(근거의 출처), `created_at` | 공고 2.5절 4번 |
| `qz_contests` | `created_at` | 기록용 |
| `qz_profiles` | `created_at` | 기록용 |
| `qz_attempts` | `is_late`(지각 제출), `leave_count`(화면 이탈 횟수), `question_order`(응시자별 문항, 선택지 순서) | 공고 2.2절 5번, 7번, 8번 |

## 단계별 문서

기본 경로를 그대로 씁니다.

- PRD `docs/PRD.md`, 설계 `docs/DESIGN.md`, 구현 계획 `docs/PLAN.md`, 시험 계획 `docs/TEST-PLAN.md`
- 커스텀 명령어 `.claude/commands/`, 스킬 `.claude/skills/`, 서브에이전트 `.claude/agents/`

## 개발

```
npm install
npm run dev          # http://localhost:3000
npm run test:unit    # 단위 시험
npm run test:db      # DB 시험(.env.local에 SUPABASE_SECRET_KEY 필요)
npm run test:e2e     # 화면 시험(BASE_URL로 배포 앱 지정 가능)
```

환경 변수는 `.env.example`을 참고합니다.
