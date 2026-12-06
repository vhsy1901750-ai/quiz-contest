<!-- 2026-12-07 02:40 KST -->

# CLAUDE.md

기말 과제 「공정한 온라인 퀴즈 대회 웹 앱」 저장소. Next.js 16.5(App Router) + Supabase + Vercel.

## 먼저 읽을 것

- 공고 원문: `docs/기말 과제 공고 261126.md`, `docs/기말 과제 공고 261204.pdf`(12/04 보완 6건). 규칙의 최종 기준.
- 요구사항: `docs/PRD.md`(R-01~R-35), 설계: `docs/DESIGN.md`, 구현 계획: `docs/PLAN.md`, 시험 계획: `docs/TEST-PLAN.md`
- Next.js 16.5는 학습 데이터와 다르다. 코드 전에 `AGENTS.md`의 안내대로 `node_modules/next/dist/docs/`를 읽는다.

## 꼭 지킬 것

- 규칙은 DB 함수(security definer, `set search_path = ''`)에 둔다. 화면에서만 막고 끝내지 않는다. publishable 키로 DB에 직접 요청해도 막혀야 한다.
- 모든 `qz_` 테이블은 RLS를 켜고 `anon`, `authenticated` 권한을 회수한 뒤 필요한 것만 준다. 함수는 `public` 실행 권한을 회수한다.
- 시간 판단은 DB의 `now()`로만 한다. 시각 칸 입력은 `lib/time.ts`의 `parseKstInput`으로 한국 시각으로 해석한다(Vercel은 UTC).
- `data-testid`는 공고 2.6절 이름 그대로 쓴다. 화면마다 `result`는 1개. `result` 첫 낱말은 「제출」, 「지각」, 「막힘」, 「실패」.
- 오픈라우터 키, Supabase secret 키는 브라우저 번들과 저장소에 두지 않는다. `NEXT_PUBLIC_`을 붙이지 않는다. Vercel에는 secret 키를 넣지 않는다.
- 시험 데이터에 실제 사람 이름을 쓰지 않는다(시험출제자1 같은 이름).
- `cacheComponents`는 끈 상태를 유지한다(지난 화면이 DOM에 숨어 남아 표지가 겹치는 것을 막기 위함).

## 확인과 보고

- 「확인했다」, 「통과했다」, 「막았다」고 보고할 때는 같은 응답에서 실제로 실행한 명령과 출력을 함께 보인다. 실행하지 않았으면 「확인하지 않음」이라고 쓴다.
- 클로드의 결과에서 틀린 곳이 드러나면 고치기 전 상태를 먼저 커밋한다(보고서 증거용). 출력 원문은 `docs/evidence/`에 남긴다.
- 배포 대상 작업은 배포 주소에서 확인하기 전에는 「완료」라고 하지 않는다.

## 명령

- 단위 시험: `npm run test:unit` (`TZ=UTC`로 실행)
- DB 시험: `npm run test:db` (`.env.local`에 `SUPABASE_SECRET_KEY` 필요. 실제 Supabase 프로젝트에 시험 계정을 만든다)
- 화면 시험: `npm run test:e2e` (`BASE_URL`로 대상 지정)
- 빌드: `npm run build`

## 한국어

- 가운뎃점 대신 쉼표, 완결된 문장의 UI 메시지는 마침표, 보조용언은 띄어 쓴다.
- 새 파일 첫머리에 생성 일시 주석(한국 시각은 PowerShell `Get-Date -Format "yyyy-MM-dd HH:mm"`로 확인. Git Bash의 `TZ=Asia/Seoul date`는 이 PC에서 UTC를 낸다).
