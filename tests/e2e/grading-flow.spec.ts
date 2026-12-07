// 2026-12-07 23:31 KST
// 공고의 채점 순서(2.6.10, 3.1.1 기본 기능 8가지)를 실제 시간 그대로 따라가는 점검. 약 15분 걸린다.
// 실행: BASE_URL=https://quiz-contest-sage.vercel.app npx playwright test tests/e2e/grading-flow.spec.ts
// 계정은 채점용 계정이 아니라 시험 계정을 만들어 쓰고 끝나면 지운다.
import { expect, type Page, test } from '@playwright/test';
import { createUser, deleteUsers, kstLocal, login, SOURCE } from './support';

test.afterAll(deleteUsers);

/** 공고 2.6.11 표지 점검 코드와 같은 목록. 이 화면의 공고 표지와 공고에 없는 이름을 돌려준다. */
async function testids(page: Page): Promise<{ ok: string[]; bad: string[] }> {
  return page.evaluate(() => {
    const ALL = ['login-email', 'login-password', 'login-submit', 'login-github', 'logout', 'contest-title', 'contest-starts',
      'contest-ends', 'contest-save', 'contest-new', 'question-body', 'question-choice-1', 'question-choice-2', 'question-choice-3',
      'question-choice-4', 'question-correct', 'question-save', 'source-text', 'source-save', 'ai-draft', 'question-criterion',
      'question-evidence', 'question-evidence-source', 'question-approve', 'contest-link', 'start-attempt', 'attempt-question',
      'answer-choice', 'leave-count', 'submit-answers', 'result', 'my-answers', 'my-score', 'my-answer-row', 'my-choice',
      'correct-choice', 'my-answers-link', 'leaderboard-row', 'rank', 'name', 'score', 'elapsed', 'leaderboard-link', 'build-sha', 'submitter'];
    const here = [...new Set([...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')!))];
    return { ok: ALL.filter((t) => here.includes(t)), bad: here.filter((t) => !ALL.includes(t)) };
  });
}

async function expectTestids(page: Page, label: string, must: string[]) {
  const r = await testids(page);
  console.log(`[${label}] ① ${r.ok.join(', ')} | ② ${r.bad.join(', ') || '없음'}`);
  for (const t of must) expect(r.ok, `${label}: ${t}`).toContain(t);
  expect(r.bad.filter((b) => b !== 'question-unapprove'), `${label}: 공고에 없는 이름`).toEqual([]);
}

test('grading flow on real time', async ({ browser }) => {
  test.setTimeout(20 * 60_000);
  const setter = await createUser('setter', '흐름출제자');
  const p1 = await createUser('player', '흐름응시자1');
  const p2 = await createUser('player', '흐름응시자2');
  const sp = await (await browser.newContext()).newPage();
  const pp1 = await (await browser.newContext()).newPage();
  const pp2 = await (await browser.newContext()).newPage();
  const anon = await (await browser.newContext()).newPage();

  // 외부인 첫 화면
  await anon.goto('/');
  await expectTestids(anon, '외부인 첫 화면', ['login-email', 'login-password', 'login-submit', 'login-github', 'build-sha', 'submitter']);

  // ① 대회 개최: 2분 30초 뒤(분 단위로 올림) 시작, 6분 길이, 한국 시각 datetime-local
  await login(sp, setter);
  await expectTestids(sp, '출제자 첫 화면', ['logout', 'contest-new']);
  await sp.getByTestId('contest-new').click();
  await sp.waitForURL('**/contests/new');
  await sp.getByTestId('contest-title').waitFor();
  await expectTestids(sp, '대회 열기', ['contest-title', 'contest-starts', 'contest-ends', 'contest-save']);
  const starts = new Date(Math.ceil((Date.now() + 150_000) / 60_000) * 60_000);
  const ends = new Date(starts.getTime() + 6 * 60_000);
  await sp.getByTestId('contest-title').fill('채점 흐름 대회');
  await sp.getByTestId('contest-starts').fill(kstLocal(starts));
  await sp.getByTestId('contest-ends').fill(kstLocal(ends));
  await sp.getByTestId('contest-save').click();
  await sp.waitForURL(/\/contests\/[0-9a-f-]{36}$/);
  const contestUrl = sp.url();

  // ② 자료 → 문항 5개 저장 → 본문이 보이는 초안의 승인 단추
  await sp.getByTestId('source-text').fill(SOURCE);
  await sp.getByTestId('source-save').click();
  await expect(sp.getByTestId('result')).toBeVisible();
  for (let i = 1; i <= 5; i++) {
    const body = `흐름 문항 ${i}번: 한라산의 높이는?`;
    await sp.getByTestId('question-body').fill(body);
    await sp.getByTestId('question-choice-1').fill(`1947미터 ${i}`);
    await sp.getByTestId('question-choice-2').fill(`1950미터 ${i}`);
    await sp.getByTestId('question-choice-3').fill(`1708미터 ${i}`);
    await sp.getByTestId('question-choice-4').fill(`2000미터 ${i}`);
    await sp.getByTestId('question-correct').fill('1');
    await sp.getByTestId('question-criterion').fill('');
    await sp.getByTestId('question-evidence').fill('높이는 1947미터이다.');
    await sp.getByTestId('question-evidence-source').fill('시험 자료');
    await sp.getByTestId('question-save').click();
    const card = sp.locator('[data-card]').filter({ hasText: body });
    await card.getByTestId('question-approve').click();
    await expect(card.getByTestId('question-approve')).toHaveCount(0);
  }
  await expectTestids(sp, '출제자 대회 화면(시작 전)', ['source-text', 'source-save', 'ai-draft', 'question-body', 'question-save', 'question-criterion', 'question-evidence', 'question-evidence-source']);

  // 시작 시각까지 기다림(서버 시각 기준. 여유 5초)
  await new Promise((r) => setTimeout(r, Math.max(0, starts.getTime() - Date.now() + 5_000)));

  // ③ 응시자1: 첫 화면 대회 링크 → 응시 시작 → 전체 문항 → 제출 → 「제출」
  await login(pp1, p1);
  await pp1.getByTestId('contest-link').filter({ hasText: '채점 흐름 대회' }).first().click();
  await pp1.waitForURL(contestUrl);
  await pp1.getByTestId('start-attempt').click();
  await pp1.waitForURL('**/attempt');
  await expect(pp1.getByTestId('attempt-question')).toHaveCount(5);
  await expectTestids(pp1, '응시 화면', ['attempt-question', 'answer-choice', 'submit-answers']);
  const qs = pp1.getByTestId('attempt-question');
  for (let i = 0; i < 5; i++) {
    const choices = qs.nth(i).getByTestId('answer-choice');
    await expect(choices).toHaveCount(4);
    await choices.nth(i % 4).click();
  }
  await pp1.getByTestId('submit-answers').click();
  await expect(pp1.getByTestId('result')).toHaveText(/^제출/);

  // ④ 내 답안과 점수(공개 전에는 맞고 틀림 없음)
  await pp1.goto(contestUrl);
  await expectTestids(pp1, '응시자1 대회 화면(제출 뒤)', ['my-answers', 'my-score', 'my-answer-row', 'my-choice', 'leaderboard-row']);
  for (const t of await pp1.getByTestId('my-answer-row').allTextContents()) expect(t).not.toMatch(/정답|오답|맞음|틀림|✓/);
  await expect(pp1.getByTestId('correct-choice')).toHaveCount(0);

  // 응시자2: 시작하고 300초 + 15초 뒤 제출 → 「지각」
  await login(pp2, p2);
  await pp2.goto(contestUrl);
  await pp2.getByTestId('start-attempt').click();
  await pp2.waitForURL('**/attempt');
  await pp2.waitForTimeout(315_000);
  await expect(pp2.getByTestId('attempt-question')).toHaveCount(5);
  await pp2.getByTestId('answer-choice').first().click();
  await pp2.getByTestId('submit-answers').click();
  await expect(pp2.getByTestId('result')).toHaveText(/^지각/);

  // ⑤ ⑥ 순위표: 지각 제외, 외부인도 첫 화면 → 대회 화면으로 확인
  await anon.goto('/');
  await anon.getByTestId('contest-link').filter({ hasText: '채점 흐름 대회' }).first().click();
  await anon.waitForURL(contestUrl);
  await anon.getByTestId('leaderboard-row').first().waitFor();
  await expectTestids(anon, '외부인 대회 화면', ['leaderboard-row', 'rank', 'name', 'score', 'elapsed']);
  await expect(anon.getByTestId('leaderboard-row')).toHaveCount(1);
  await expect(anon.getByTestId('leaderboard-row').getByTestId('name')).toHaveText('흐름응시자1');
  for (const t of ['rank', 'score', 'elapsed']) await expect(anon.getByTestId(t)).toHaveText(/^\d+$/);

  // 출제자: 시작 뒤 편집 단추 없음, 응시 목록 이탈 횟수 2건
  await sp.goto(contestUrl);
  await expect(sp.getByTestId('leave-count')).toHaveCount(2);
  for (const t of ['question-approve', 'question-save', 'source-save']) await expect(sp.getByTestId(t)).toHaveCount(0);

  // 정답 공개(종료 + 5분) 뒤 응시자1에게 정답 선택지가 보임
  await new Promise((r) => setTimeout(r, Math.max(0, ends.getTime() + 5 * 60_000 - Date.now() + 5_000)));
  await pp1.goto(contestUrl);
  await expect(pp1.getByTestId('correct-choice')).toHaveCount(5);
  await expectTestids(pp1, '응시자1 대회 화면(공개 뒤)', ['correct-choice']);
});
