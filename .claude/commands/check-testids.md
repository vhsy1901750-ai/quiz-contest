---
description: 화면마다 공고 2.6.11 표지 점검 코드를 Playwright MCP로 실행해 data-testid 누락과 오타를 찾는다
argument-hint: [배포 주소, 비우면 https://quiz-contest-sage.vercel.app]
---
<!-- 2026-12-07 23:06 KST -->

대상 주소: $ARGUMENTS (비었으면 https://quiz-contest-sage.vercel.app)

Playwright MCP로 아래 화면을 차례로 열고, 화면마다 공고 2.6.11의 점검 코드(`docs/기말 과제 공고 261126.md`의 js 블록)를 `browser_evaluate`로 실행한다. 콘솔 대신 함수의 반환값으로 ①, ② 줄을 받는다.

1. 로그인하지 않은 첫 화면: login-email, login-password, login-submit, login-github, contest-link, build-sha, submitter
2. 출제자로 로그인한 첫 화면: logout, contest-new, contest-link
3. 대회 열기 화면: contest-title, contest-starts, contest-ends, contest-save, source-text
4. 출제자의 시작 전 대회 화면: source-text, source-save, ai-draft, question-body, question-choice-1~4, question-correct, question-save, question-criterion, question-evidence, question-evidence-source, question-approve(초안이 있을 때), leave-count(응시가 있을 때)
5. 응시자의 진행 중 대회 화면: start-attempt
6. 응시 화면: attempt-question, answer-choice(문항마다 4개, attempt-question 안), submit-answers, result(제출 뒤)
7. 제출 뒤 대회 화면: my-answers, my-score, my-answer-row, my-choice, leaderboard-row, rank, name, score, elapsed
8. 외부인의 대회 화면: leaderboard-row

로그인은 채점용 계정이 아니라 시험 계정으로 한다. 비밀번호는 사용자가 직접 넣는다.

보고: 화면마다 ① 줄과 ② 줄 원문, 있어야 하는데 없는 표지, ②에 나온 이름(question-unapprove는 의도한 것). 결과는 표지만 확인한 것이며 채점 통과를 뜻하지 않는다고 덧붙인다.
