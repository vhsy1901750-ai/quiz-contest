// 2026-12-07 22:56 KST
// 응시, 이탈 기록, 제출, 내 답안(PRD R-14~R-27, 공고 2.6.6~2.6.7, 12/04 보완)
import { expect, type Page, test } from '@playwright/test';
import { admin, createContest, createUser, deleteUsers, login } from './support';

test.afterAll(deleteUsers);

async function startFromContestPage(page: Page, contestId: string) {
  await page.goto(`/contests/${contestId}`);
  await page.getByTestId('start-attempt').click();
  await page.waitForURL(`**/contests/${contestId}/attempt`);
}

async function attemptIdOf(contestId: string, playerId: string): Promise<string> {
  const { data } = await admin().from('qz_attempts').select('id').eq('contest_id', contestId).eq('player_id', playerId).single();
  return data!.id;
}

test('player starts, sees all questions on one page with 4 answer-choice inside each attempt-question, submits', async ({ page }) => {
  const s = await createUser('setter', '응시출제자');
  const p = await createUser('player', '응시자하나');
  const { id } = await createContest(s.id, { startsInMin: -1, approved: 5 });
  await login(page, p);
  await startFromContestPage(page, id);
  const qs = page.getByTestId('attempt-question');
  await expect(qs).toHaveCount(5);
  for (let i = 0; i < 5; i++) await expect(qs.nth(i).getByTestId('answer-choice')).toHaveCount(4);
  await expect(page.getByTestId('answer-choice')).toHaveCount(20);
  for (let i = 0; i < 5; i++) await qs.nth(i).getByTestId('answer-choice').first().click();
  await page.getByTestId('submit-answers').click();
  await expect(page.getByTestId('result')).toHaveText(/^제출/);
  const { data } = await admin().from('qz_attempts').select('submitted_at, is_late').eq('contest_id', id).single();
  expect(data!.submitted_at).not.toBeNull();
  expect(data!.is_late).toBe(false);
});

test('reload resumes the same attempt with the same order; contest page shows resume, not start-attempt', async ({ page }) => {
  const s = await createUser('setter', '이어출제자');
  const p = await createUser('player', '이어응시자');
  const { id } = await createContest(s.id, { startsInMin: -1, approved: 6 });
  await login(page, p);
  await startFromContestPage(page, id);
  const before = await page.getByTestId('attempt-question').allTextContents();
  await page.getByTestId('attempt-question').first().getByTestId('answer-choice').nth(2).click();
  await page.reload();
  expect(await page.getByTestId('attempt-question').allTextContents()).toEqual(before);
  await expect(page.getByTestId('attempt-question').first().getByTestId('answer-choice').nth(2)).toBeChecked();
  await page.goto(`/contests/${id}`);
  await expect(page.getByTestId('start-attempt')).toHaveCount(0);
  await page.getByRole('link', { name: '이어 풀기' }).click();
  await page.waitForURL(`**/contests/${id}/attempt`);
  const { data } = await admin().from('qz_attempts').select('id').eq('contest_id', id);
  expect(data).toHaveLength(1);
});

test('leaving the tab increments leave count shown to player and in setter leave-count', async ({ page, browser }) => {
  const s = await createUser('setter', '이탈감독');
  const p = await createUser('player', '이탈응시자');
  const { id } = await createContest(s.id, { startsInMin: -1, approved: 5 });
  await login(page, p);
  await startFromContestPage(page, id);
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  }
  await expect(page.getByText('응시 화면을 2번 벗어났습니다. 이 횟수는 출제자에게 보입니다.')).toBeVisible();
  const setterPage = await (await browser.newContext()).newPage();
  await login(setterPage, s);
  await setterPage.goto(`/contests/${id}`);
  await expect(setterPage.getByTestId('leave-count')).toHaveText('2');
});

test('after 300s the attempt page still shows questions; submit → 지각, not on leaderboard', async ({ page }) => {
  const s = await createUser('setter', '지각출제자');
  const p = await createUser('player', '지각응시자');
  const { id } = await createContest(s.id, { startsInMin: -10, approved: 5 });
  await login(page, p);
  await startFromContestPage(page, id);
  const aid = await attemptIdOf(id, p.id);
  await admin().from('qz_attempts').update({ started_at: new Date(Date.now() - 315_000).toISOString() }).eq('id', aid);
  await page.reload();
  await expect(page.getByTestId('attempt-question')).toHaveCount(5);
  await page.getByTestId('answer-choice').first().click();
  await page.getByTestId('submit-answers').click();
  await expect(page.getByTestId('result')).toHaveText(/^지각/);
  await page.goto(`/contests/${id}`);
  await expect(page.getByTestId('leaderboard-row')).toHaveCount(0);
  await expect(page.getByTestId('my-score')).toHaveText('0');
});

test('my-answer-row has no answer words before reveal; correct-choice appears after reveal', async ({ page }) => {
  const s = await createUser('setter', '공개출제자');
  const p = await createUser('player', '공개응시자');
  const { id } = await createContest(s.id, { startsInMin: -2, approved: 5 });
  await login(page, p);
  await startFromContestPage(page, id);
  const qs = page.getByTestId('attempt-question');
  for (let i = 0; i < 5; i++) await qs.nth(i).getByTestId('answer-choice').nth(1).click();
  await page.getByTestId('submit-answers').click();
  await expect(page.getByTestId('result')).toHaveText(/^제출/);
  await page.goto(`/contests/${id}`);
  const area = page.getByTestId('my-answers');
  await expect(area).toBeVisible();
  await expect(area.getByTestId('my-score')).toHaveText(/^\d+$/);
  const rows = area.getByTestId('my-answer-row');
  await expect(rows).toHaveCount(5);
  for (const t of await rows.allTextContents()) expect(t).not.toMatch(/정답|오답|맞음|틀림|✓/);
  await expect(area.getByTestId('my-choice')).toHaveCount(5);
  await expect(area.getByTestId('correct-choice')).toHaveCount(0);

  await admin().from('qz_contests').update({ starts_at: new Date(Date.now() - 70 * 60_000).toISOString(), ends_at: new Date(Date.now() - 6 * 60_000).toISOString() }).eq('id', id);
  await page.reload();
  await expect(area.getByTestId('correct-choice')).toHaveCount(5);
});

test('setter sees no start-attempt; anon sees no start-attempt', async ({ page }) => {
  const s = await createUser('setter', '시작불가출제자');
  const { id } = await createContest(s.id, { startsInMin: -1, approved: 5 });
  await page.goto(`/contests/${id}`);
  await expect(page.getByTestId('start-attempt')).toHaveCount(0);
  await login(page, s);
  await page.goto(`/contests/${id}`);
  await expect(page.getByTestId('start-attempt')).toHaveCount(0);
});

test('start with too few approved questions shows 막힘 or no button', async ({ page }) => {
  const s = await createUser('setter', '부족출제자');
  const p = await createUser('player', '부족응시자');
  const { id } = await createContest(s.id, { startsInMin: -1, approved: 4 });
  await login(page, p);
  await page.goto(`/contests/${id}`);
  const btn = page.getByTestId('start-attempt');
  if ((await btn.count()) > 0) {
    await btn.click();
    await expect(page.getByTestId('result')).toHaveText(/^막힘/);
  }
  const { data } = await admin().from('qz_attempts').select('id').eq('contest_id', id);
  expect(data).toHaveLength(0);
});
