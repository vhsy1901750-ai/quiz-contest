// 2026-12-07 22:38 KST
// 첫 화면 대회 목록과 대회 개최(PRD R-05, R-06, R-08, 공고 2.6.1, 2.6.3, 2.6.10)
import { expect, test } from '@playwright/test';
import { admin, createUser, deleteUsers, login, kstLocal } from './support';

test.afterAll(deleteUsers);

test('home lists 51 contests in all states without paging', async ({ page }) => {
  const s = await createUser('setter', '목록출제자');
  const now = Date.now();
  const rows = Array.from({ length: 51 }, (_, i) => {
    const offsetMin = i % 3 === 0 ? 60 : i % 3 === 1 ? -10 : -120; // 시작 전, 진행 중, 끝남
    const starts = new Date(now + offsetMin * 60_000);
    return {
      setter_id: s.id,
      title: `목록 시험 ${i}`,
      starts_at: starts.toISOString(),
      ends_at: new Date(starts.getTime() + 60 * 60_000).toISOString(),
    };
  });
  const { error } = await admin().from('qz_contests').insert(rows);
  if (error) throw error;
  await page.goto('/');
  for (const i of [0, 1, 2, 50]) await expect(page.getByTestId('contest-link').filter({ hasText: new RegExp(`^목록 시험 ${i}$`) })).toHaveCount(1);
  expect(await page.getByTestId('contest-link').count()).toBeGreaterThanOrEqual(51);
  await expect(page.getByText('더 보기')).toHaveCount(0);
});

test('anon and player see no contest-new', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('contest-new')).toHaveCount(0);
  const p = await createUser('player', '응시자갑');
  await login(page, p);
  await expect(page.getByTestId('contest-new')).toHaveCount(0);
});

test('setter creates contest with KST datetime-local input', async ({ page }) => {
  const s = await createUser('setter', '개최출제자');
  await login(page, s);
  await page.getByTestId('contest-new').click();
  const starts = new Date(Date.now() + 30 * 60_000);
  starts.setSeconds(0, 0);
  const ends = new Date(starts.getTime() + 60 * 60_000);
  await page.getByTestId('contest-title').fill('개최 시험 대회');
  await page.getByTestId('contest-starts').fill(kstLocal(starts));
  await page.getByTestId('contest-ends').fill(kstLocal(ends));
  await page.getByTestId('source-text').fill('한라산은 남한에서 가장 높은 산이다.');
  await page.getByTestId('contest-save').click();
  await page.waitForURL(/\/contests\/[0-9a-f-]{36}$/);
  const id = page.url().split('/').pop()!;
  const { data } = await admin().from('qz_contests').select('title, starts_at, ends_at').eq('id', id).single();
  expect(data!.title).toBe('개최 시험 대회');
  expect(new Date(data!.starts_at).getTime()).toBe(starts.getTime());
  expect(new Date(data!.ends_at).getTime()).toBe(ends.getTime());
  const { data: src } = await admin().from('qz_contest_sources').select('source_text').eq('contest_id', id).single();
  expect(src!.source_text).toBe('한라산은 남한에서 가장 높은 산이다.');
  await expect(page.getByRole('heading', { name: '개최 시험 대회' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByTestId('contest-link').filter({ hasText: '개최 시험 대회' })).toHaveCount(1);
});

test('text input with +09:00 offset is accepted too', async ({ page }) => {
  const s = await createUser('setter', '오프셋출제자');
  await login(page, s);
  await page.goto('/contests/new');
  const starts = new Date(Date.now() + 40 * 60_000);
  starts.setSeconds(0, 0);
  const ends = new Date(starts.getTime() + 6 * 60_000);
  // 채점 프로그램이 글 칸에 넣는 형식. datetime-local 칸에는 이 값을 직접 넣을 수 없으므로 폼 값을 바꿔 보낸다.
  await page.getByTestId('contest-title').fill('오프셋 대회');
  await page.getByTestId('contest-starts').evaluate((el, v) => { el.setAttribute('type', 'text'); (el as HTMLInputElement).value = v; }, `${kstLocal(starts)}:00+09:00`);
  await page.getByTestId('contest-ends').evaluate((el, v) => { el.setAttribute('type', 'text'); (el as HTMLInputElement).value = v; }, `${kstLocal(ends)}:00+09:00`);
  await page.getByTestId('contest-save').click();
  await page.waitForURL(/\/contests\/[0-9a-f-]{36}$/);
  const { data } = await admin().from('qz_contests').select('starts_at').eq('id', page.url().split('/').pop()!).single();
  expect(new Date(data!.starts_at).getTime()).toBe(starts.getTime());
});

test('creating contest with start in the past shows 막힘', async ({ page }) => {
  const s = await createUser('setter', '과거출제자');
  await login(page, s);
  await page.goto('/contests/new');
  const starts = new Date(Date.now() - 10 * 60_000);
  await page.getByTestId('contest-title').fill('과거 대회');
  await page.getByTestId('contest-starts').fill(kstLocal(starts));
  await page.getByTestId('contest-ends').fill(kstLocal(new Date(starts.getTime() + 60 * 60_000)));
  await page.getByTestId('contest-save').click();
  await expect(page.getByTestId('result')).toHaveText(/^막힘/);
});

test('blocked contest save keeps what the setter typed (case A)', async ({ page }) => {
  const s = await createUser('setter', '입력유지출제자');
  await login(page, s);
  await page.goto('/contests/new');
  const starts = new Date(Date.now() + 30 * 60_000);
  const ends = new Date(starts.getTime() + 2 * 60_000); // 6분보다 짧아 막힘
  await page.getByTestId('contest-title').fill('제주');
  await page.getByTestId('contest-starts').fill(kstLocal(starts));
  await page.getByTestId('contest-ends').fill(kstLocal(ends));
  await page.getByTestId('source-text').fill('제주도는 대한민국에서 가장 큰 섬이다.');
  await page.getByTestId('contest-save').click();
  await expect(page.getByTestId('result')).toHaveText(/^막힘: 대회 길이/);
  await expect(page.getByTestId('contest-title')).toHaveValue('제주');
  await expect(page.getByTestId('contest-starts')).toHaveValue(kstLocal(starts));
  await expect(page.getByTestId('contest-ends')).toHaveValue(kstLocal(ends));
  await expect(page.getByTestId('source-text')).toHaveValue('제주도는 대한민국에서 가장 큰 섬이다.');
});

test('player opening /contests/new sees 막힘 or no form', async ({ page }) => {
  const p = await createUser('player', '응시자을');
  await login(page, p);
  await page.goto('/contests/new');
  await expect(page.getByTestId('contest-save')).toHaveCount(0);
});
