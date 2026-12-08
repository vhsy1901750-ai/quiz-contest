// 2026-12-09 00:13 KST
// 보고서용 화면 캡처. CAPTURE=1일 때만 돈다(평소 시험에서는 건너뜀).
// 실행: 로컬 서버를 NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA=<현재 커밋>으로 띄운 뒤
//       CAPTURE=1 BASE_URL=http://localhost:3200 npx playwright test tests/e2e/screenshots.spec.ts
// 시험 계정(시험출제자, 시험응시자)을 만들어 쓰고 끝나면 지운다. 캡처는 report/images/에 저장한다.
import { expect, test } from '@playwright/test';
import { admin, createContest, createUser, deleteUsers, login } from './support';

test.skip(!process.env.CAPTURE, 'CAPTURE=1일 때만 캡처한다');
test.afterAll(deleteUsers);
test.use({ viewport: { width: 900, height: 900 } });

const dir = 'report/images';

test('출제자의 응시 목록(화면 이탈 횟수)', async ({ page }) => {
  const s = await createUser('setter', '시험출제자');
  const p1 = await createUser('player', '시험응시자1');
  const p2 = await createUser('player', '시험응시자2');
  const { id } = await createContest(s.id, { title: '응시 목록 캡처 대회', startsInMin: -10, approved: 5 });
  const started = Date.now() - 8 * 60_000;
  await admin().from('qz_attempts').insert([
    { contest_id: id, player_id: p1.id, question_order: [], leave_count: 2, score: 4, is_late: false,
      started_at: new Date(started).toISOString(), submitted_at: new Date(started + 95_000).toISOString() },
    { contest_id: id, player_id: p2.id, question_order: [], leave_count: 5,
      started_at: new Date(started + 60_000).toISOString() },
  ]);
  await login(page, s);
  await page.goto(`/contests/${id}`);
  await expect(page.getByTestId('leave-count')).toHaveCount(2);
  await page.screenshot({ path: `${dir}/attempt-list-leave-count.png`, fullPage: true });
});

test('사례 B 고치기 전: 승인이 막혀도 결과 글이 카드 근처에 보이지 않음', async ({ page }) => {
  const s = await createUser('setter', '시험출제자');
  const { id } = await createContest(s.id, { title: '승인 결과 캡처 대회', startsInMin: 60 });
  await login(page, s);
  await page.goto(`/contests/${id}`);
  await page.getByTestId('question-body').fill('한라산의 높이는?');
  await page.getByTestId('question-choice-1').fill('1947미터');
  await page.getByTestId('question-choice-2').fill('1708미터');
  await page.getByTestId('question-choice-3').fill('1915미터');
  await page.getByTestId('question-choice-4').fill('2744미터');
  await page.getByTestId('question-correct').fill('1');
  await page.getByTestId('question-evidence').fill('높이는 1947미터이다.');
  // 근거의 출처는 일부러 비운다.
  await page.getByTestId('question-save').click();
  const card = page.locator('[data-card]').filter({ hasText: '한라산의 높이는?' });
  await card.getByTestId('question-approve').click();
  await expect(page.getByTestId('result')).toHaveText(/^막힘: 근거의 출처/);
  // ① 승인 단추를 누른 자리(카드)만 보이는 화면: 결과 글은 화면 밖
  await card.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.screenshot({ path: `${dir}/case-b-before-1-card-view.png` });
  // ② 맨 위로 올리면 보이는 막힘 글
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `${dir}/case-b-before-2-top-view.png` });
  // ③ 전체 화면(결과 글과 카드 사이의 거리, 맨 아래 build-sha)
  await page.screenshot({ path: `${dir}/case-b-before-3-full-page.png`, fullPage: true });
});

test('외부인이 보는 순위표', async ({ page }) => {
  const s = await createUser('setter', '시험출제자');
  const p1 = await createUser('player', '시험응시자1');
  const p2 = await createUser('player', '시험응시자2');
  const p3 = await createUser('player', '시험응시자3');
  const { id } = await createContest(s.id, { title: '순위표 캡처 대회', startsInMin: -20, approved: 5 });
  const t = Date.now() - 15 * 60_000;
  const row = (pid: string, score: number, sec: number, late = false) => ({
    contest_id: id, player_id: pid, question_order: [], score, is_late: late,
    started_at: new Date(t).toISOString(), submitted_at: new Date(t + sec * 1000).toISOString(),
  });
  await admin().from('qz_attempts').insert([row(p1.id, 5, 120), row(p2.id, 5, 120), row(p3.id, 0, 320, true)]);
  await page.goto(`/contests/${id}`);
  await expect(page.getByTestId('leaderboard-row')).toHaveCount(2);
  await page.screenshot({ path: `${dir}/leaderboard-anon.png`, fullPage: true });
});
