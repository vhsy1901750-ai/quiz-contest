// 2026-12-07 22:46 KST
// 대회 화면의 출제자 영역(PRD R-07, R-09~R-12, R-22, R-27, R-29, 공고 2.6.4~2.6.5, 2.6.8, 2.6.10)
import { expect, type Page, test } from '@playwright/test';
import { admin, createContest, createUser, deleteUsers, login, SOURCE } from './support';

test.afterAll(deleteUsers);

async function fillQuestion(page: Page, body: string, over: Partial<Record<'criterion' | 'evidence' | 'source' | 'c4', string>> = {}) {
  await page.getByTestId('question-body').fill(body);
  await page.getByTestId('question-choice-1').fill('1947미터');
  await page.getByTestId('question-choice-2').fill('1950미터');
  await page.getByTestId('question-choice-3').fill('1708미터');
  await page.getByTestId('question-choice-4').fill(over.c4 ?? '2000미터');
  await page.getByTestId('question-correct').fill('1');
  await page.getByTestId('question-criterion').fill(over.criterion ?? '');
  await page.getByTestId('question-evidence').fill(over.evidence ?? '높이는 1947미터이다.');
  await page.getByTestId('question-evidence-source').fill(over.source ?? '시험 자료');
  await page.getByTestId('question-save').click();
}

/** 본문 글이 보이는 초안 카드의 승인 단추(채점 프로그램 방식). */
const approveOf = (page: Page, body: string) =>
  page.locator('[data-card]').filter({ hasText: body }).getByTestId('question-approve');

test('setter saves source, adds question, approves it via the card that shows its body', async ({ page }) => {
  const s = await createUser('setter', '문항출제자');
  const { id } = await createContest(s.id);
  await login(page, s);
  await page.goto(`/contests/${id}`);
  await page.getByTestId('source-text').fill(`${SOURCE}\n추가 자료 문장이다.`);
  await page.getByTestId('source-save').click();
  await expect(page.getByTestId('result')).not.toHaveText(/^막힘/);
  await fillQuestion(page, '한라산의 높이는 몇 미터인가?');
  await expect(page.getByText('한라산의 높이는 몇 미터인가?')).toBeVisible();
  await approveOf(page, '한라산의 높이는 몇 미터인가?').click();
  await expect(approveOf(page, '한라산의 높이는 몇 미터인가?')).toHaveCount(0);
  const { data } = await admin().from('qz_questions').select('approved').eq('contest_id', id).single();
  expect(data!.approved).toBe(true);
  const { data: src } = await admin().from('qz_contest_sources').select('source_text').eq('contest_id', id).single();
  expect(src!.source_text).toContain('추가 자료 문장이다.');
});

test('the form can be filled again for a second question', async ({ page }) => {
  const s = await createUser('setter', '연속출제자');
  const { id } = await createContest(s.id);
  await login(page, s);
  await page.goto(`/contests/${id}`);
  await fillQuestion(page, '첫째 문항');
  await expect(page.getByText('첫째 문항')).toBeVisible();
  await fillQuestion(page, '둘째 문항');
  await expect(page.getByText('둘째 문항')).toBeVisible();
  const { data } = await admin().from('qz_questions').select('body').eq('contest_id', id);
  expect(data!.map((q) => q.body).sort()).toEqual(['둘째 문항', '첫째 문항']);
});

test('approve of rule-breaking draft shows 막힘 and question stays draft', async ({ page }) => {
  const s = await createUser('setter', '규칙출제자');
  const { id } = await createContest(s.id);
  await login(page, s);
  await page.goto(`/contests/${id}`);
  await fillQuestion(page, '남한에서 가장 높은 산의 높이는?');
  await approveOf(page, '남한에서 가장 높은 산의 높이는?').click();
  await expect(page.getByTestId('result')).toHaveText(/^막힘/);
  await expect(approveOf(page, '남한에서 가장 높은 산의 높이는?')).toHaveCount(1);
  await fillQuestion(page, '자료에 없는 근거 문항', { evidence: '자료에 없는 문장이다.' });
  await approveOf(page, '자료에 없는 근거 문항').click();
  await expect(page.getByTestId('result')).toHaveText(/^막힘/);
  const { data } = await admin().from('qz_questions').select('approved').eq('contest_id', id);
  expect(data!.every((q) => !q.approved)).toBe(true);
});

test('result element is unique on the contest page', async ({ page }) => {
  const s = await createUser('setter', '유일출제자');
  const { id } = await createContest(s.id);
  await login(page, s);
  await page.goto(`/contests/${id}`);
  await fillQuestion(page, '가장 큰 문항');
  await approveOf(page, '가장 큰 문항').click();
  await expect(page.getByTestId('result')).toHaveCount(1);
});

test('ai-draft either creates drafts or shows 실패 and points to the manual form', async ({ page }) => {
  const s = await createUser('setter', 'AI출제자');
  const { id } = await createContest(s.id);
  await login(page, s);
  await page.goto(`/contests/${id}`);
  await page.getByTestId('ai-draft').click();
  const result = page.getByTestId('result');
  await expect(result).toHaveText(/^(실패|완료)/, { timeout: 40_000 });
  const text = (await result.textContent()) ?? '';
  console.log(`AI result: ${text}`);
  if (text.startsWith('실패')) {
    await expect(result).toContainText('문항 넣기');
    await expect(page.getByTestId('question-body')).toBeVisible();
  } else {
    await expect(page.getByTestId('question-approve').first()).toBeVisible();
  }
});

test('blocked approve shows its result where the setter is looking (case B)', async ({ page }) => {
  const s = await createUser('setter', '결과위치출제자');
  const { id } = await createContest(s.id);
  await page.setViewportSize({ width: 900, height: 700 });
  await login(page, s);
  await page.goto(`/contests/${id}`);
  await fillQuestion(page, '출처 없는 문항', { source: '' });
  const btn = approveOf(page, '출처 없는 문항');
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await expect(page.getByTestId('result')).toHaveText(/^막힘: 근거의 출처/);
  await expect(btn).toBeInViewport();
  await expect(page.getByTestId('result')).toBeInViewport();
});

test('blocked question save keeps what the setter typed', async ({ page }) => {
  const s = await createUser('setter', '문항유지출제자');
  const { id } = await createContest(s.id);
  await login(page, s);
  await page.goto(`/contests/${id}`);
  const longBody = '가'.repeat(1001); // 1000자를 넘어 DB가 막음
  await fillQuestion(page, longBody);
  await expect(page.getByTestId('result')).toHaveText(/^막힘: 본문/);
  await expect(page.getByTestId('question-body')).toHaveValue(longBody);
  await expect(page.getByTestId('question-choice-1')).toHaveValue('1947미터');
  await expect(page.getByTestId('question-evidence-source')).toHaveValue('시험 자료');
});

test('after start, question form and approve buttons are hidden', async ({ page }) => {
  const s = await createUser('setter', '시작출제자');
  const { id } = await createContest(s.id, { startsInMin: -1, approved: 5, drafts: 1 });
  await login(page, s);
  await page.goto(`/contests/${id}`);
  await expect(page.getByText('준비 문항 6')).toBeVisible();
  for (const t of ['question-body', 'question-save', 'question-approve', 'source-save', 'ai-draft']) {
    await expect(page.getByTestId(t)).toHaveCount(0);
  }
});

test('non-owner setter and player see no setter controls or answers', async ({ page }) => {
  const owner = await createUser('setter', '주인출제자');
  const other = await createUser('setter', '남출제자');
  const { id } = await createContest(owner.id, { approved: 5 });
  await login(page, other);
  await page.goto(`/contests/${id}`);
  for (const t of ['question-body', 'question-approve', 'source-text', 'leave-count']) await expect(page.getByTestId(t)).toHaveCount(0);
  await expect(page.getByText('준비 문항 1')).toHaveCount(0);
  await expect(page.getByText('백록담')).toHaveCount(0);
});

test('owner sees attempt list with leave-count', async ({ page }) => {
  const s = await createUser('setter', '감독출제자');
  const p = await createUser('player', '감독받는응시자');
  const { id } = await createContest(s.id, { startsInMin: -1, approved: 5 });
  await admin().from('qz_attempts').insert({ contest_id: id, player_id: p.id, question_order: [], leave_count: 3 });
  await login(page, s);
  await page.goto(`/contests/${id}`);
  await expect(page.getByText('응시 목록')).toBeVisible();
  await expect(page.getByTestId('leave-count')).toHaveText('3');
});

test('anon sees leaderboard rows with numbers only', async ({ page }) => {
  const s = await createUser('setter', '순위출제자');
  const p = await createUser('player', '순위응시자');
  const { id } = await createContest(s.id, { startsInMin: -20, approved: 5 });
  const started = Date.now() - 10 * 60_000;
  await admin().from('qz_attempts').insert({
    contest_id: id, player_id: p.id, question_order: [], score: 4, is_late: false,
    started_at: new Date(started).toISOString(), submitted_at: new Date(started + 61_500).toISOString(),
  });
  await page.goto('/');
  await page.getByTestId('contest-link').filter({ hasText: '화면 시험 대회' }).first().click();
  await page.goto(`/contests/${id}`);
  const row = page.getByTestId('leaderboard-row');
  await expect(row).toHaveCount(1);
  await expect(row.getByTestId('rank')).toHaveText('1');
  await expect(row.getByTestId('name')).toHaveText('순위응시자');
  await expect(row.getByTestId('score')).toHaveText('4');
  await expect(row.getByTestId('elapsed')).toHaveText('61');
});
