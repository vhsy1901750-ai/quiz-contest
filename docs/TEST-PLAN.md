<!-- 2026-12-07 02:07 KST -->

# 시험 계획

- 대상: `docs/PRD.md`의 R-01~R-35, 공고 3.1.1의 기본 기능 8가지
- 시험 코드의 위치와 세부 단계: `docs/PLAN.md`

## 1. 시험의 층

| 층 | 도구 | 무엇을 확인 | 언제 |
|---|---|---|---|
| 단위 | Vitest(`tests/unit`) | 한국 시각 해석, 돌아갈 주소 검사, AI 응답 해석, 하단 표지 | 커밋할 때마다 |
| DB | Vitest + supabase-js(`tests/db`) | publishable 키와 시험 계정으로 **직접 요청**을 보내 규칙 위반이 막히는지 | DB를 바꿀 때마다 |
| 화면 | Playwright(`tests/e2e`) | 공고의 채점 순서, `data-testid`, `result` 첫 낱말 | 화면을 바꿀 때마다, 배포 뒤 |
| 수동 | Playwright MCP, Supabase MCP, 브라우저 | 배포 앱 동작, 접근 설정, 깃허브 로그인 | 배포 뒤, 마감 전 |

- DB 시험은 실제 Supabase 프로젝트에 시험 계정(시험출제자1, 시험응시자1 같은 이름)을 만들어 한다. 시작 시각이 지난 대회처럼 지금 만들 수 없는 상태는 secret 키로 직접 넣고, 공격은 반드시 일반 사용자 클라이언트로 보낸다.
- 시간 판단 시험은 `started_at`, `ends_at`을 secret 키로 과거로 옮겨 만든다. 5분을 실제로 기다리지 않는다. 배포 앱 점검(Task 13)에서만 실제로 기다린다.

## 2. 규칙별 시험

| 규칙 | 막혀야 하는 요청 또는 확인할 동작 | 시험 |
|---|---|---|
| R-02, R-03, R-28 | 프로필 두 번 생성, `role` 직접 수정 | db/setter, db/direct-access |
| R-04 | 출제자가 응시 시작 | db/attempt |
| R-05 | 과거 시작, 길이 5분 59초, 24시간 1초 | db/setter |
| R-06 | `2026-12-15T09:00`이 UTC 서버에서 한국 9시 | unit/time, e2e/home |
| R-07 | 시작 뒤 문항 추가, 수정, 삭제, 승인, 승인 취소, 자료 수정 | db/setter, db/approve, e2e/setter |
| R-08 | 대회 51개가 첫 화면에 모두 보임 | e2e/home |
| R-09 | 남의 대회에 문항 추가, 승인 | db/setter, db/approve |
| R-10 | 새 문항은 초안, 응시에는 승인 문항만 | db/setter, db/attempt |
| R-11 | 최상급 기준 없음, 근거가 자료에 없음, 출처 빔, 같은 선택지 | db/approve, e2e/setter |
| R-13 | AI 실패 시 「실패」와 손 입력 안내 | unit/ai, 수동 |
| R-14 | 시작 전, 종료 뒤, 승인 4개, 21개 상태의 응시 시작 | db/attempt |
| R-15, R-16 | 두 번째 시작, 동시 시작, 새로 고침 뒤 같은 순서 | db/attempt, e2e/player |
| R-17 | 한 화면 전체 문항, 문항 안의 선택지 4개, 순서 섞임 | db/attempt, e2e/player |
| R-18~R-20 | 300초 뒤 제출은 지각 0점, 종료 뒤라도 300초 안이면 정상 | db/attempt, e2e/player |
| R-21 | 두 번째 제출, 동시 제출 | db/attempt |
| R-22 | 이탈 횟수 증가, 남의 응시에 기록 시도, 제출 뒤 기록 | db/attempt, e2e/player |
| R-23, R-27 | 점수, 풀이 시간 버림, 동점 순위 1, 1, 3, 지각과 미제출 제외, 외부인 열람 | db/read, e2e/setter |
| R-24, R-25 | 공개 전 정답 비노출, 공개 뒤 노출, 공개 전 행 안의 금지 낱말 | db/read, e2e/player |
| R-26, R-34 | 남의 응시 화면, 남의 결과, 순위표에 이메일 | db/read |
| R-29 | 금지 동작 단추 숨김 또는 「막힘」 | e2e/setter, e2e/player |
| R-30, R-33 | 문항, 정답, 근거, 자료 직접 읽기 | db/direct-access |
| R-31 | 화면마다 공고 표지 점검 코드 실행 | `.claude/commands/check-testids.md` |
| R-32 | 브라우저 번들과 저장소에 키 없음 | 수동: `git log -p`에서 키 문자열 검색, 배포 앱 JS에서 검색 |
| R-35 | `next=//evil.com` | unit/safe-next |

## 3. 기본 기능 8가지(공고 3.1.1)

배포 앱에서 `tests/e2e/grading-flow.spec.ts`로 확인한다. 깃허브 로그인(⑦)과 AI 초안(⑧)은 사람이 화면으로도 확인하고 캡처한다.

## 4. 결과 기록 원칙

- 클로드가 「통과했다」고 보고하면, 그 응답에 시험을 실행한 도구 호출과 출력이 있는지 확인한다.
- 실패한 시험이나 실제와 다른 보고는 고치기 전 상태를 커밋하고, 출력 원문을 `docs/evidence/`에 저장한다(보고서 3.3절 5번 증거).
- 배포 앱 캡처에는 `build-sha`가 함께 보이게 찍는다.
