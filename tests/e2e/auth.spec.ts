// 2026-12-07 22:29 KST
// 로그인, 깃허브 로그인, 역할 고르기(PRD R-01~R-03, 공고 2.6.2)
import { expect, test } from '@playwright/test';
import { createUser, deleteUsers, login } from './support';

test.afterAll(deleteUsers);

test('logged-out home shows login fields, build-sha and submitter', async ({ page }) => {
  await page.goto('/');
  for (const id of ['login-email', 'login-password', 'login-submit', 'login-github', 'build-sha']) {
    await expect(page.getByTestId(id)).toBeVisible();
  }
  await expect(page.getByTestId('submitter')).toHaveText('1939 박윤진');
  await expect(page.getByTestId('logout')).toHaveCount(0);
});

test('/login also shows the login fields', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByTestId('login-email')).toBeVisible();
  await expect(page.getByTestId('login-github')).toBeVisible();
});

test('email login shows logout; logout returns to login form', async ({ page }) => {
  const u = await createUser('setter', '시험출제자');
  await login(page, u);
  await expect(page.getByText('시험출제자')).toBeVisible();
  await page.getByTestId('logout').click();
  await expect(page.getByTestId('login-email')).toBeVisible();
});

test('wrong password shows a message and stays logged out', async ({ page }) => {
  const u = await createUser('player', '시험응시자');
  await page.goto('/');
  await page.getByTestId('login-email').fill(u.email);
  await page.getByTestId('login-password').fill('wrong-password');
  await page.getByTestId('login-submit').click();
  await expect(page.getByText('로그인하지 못했습니다')).toBeVisible();
  await expect(page.getByTestId('logout')).toHaveCount(0);
});

test('wrong password keeps the typed email', async ({ page }) => {
  const u = await createUser('player', '이메일유지응시자');
  await page.goto('/');
  await page.getByTestId('login-email').fill(u.email);
  await page.getByTestId('login-password').fill('wrong-password');
  await page.getByTestId('login-submit').click();
  await expect(page.getByText('로그인하지 못했습니다')).toBeVisible();
  await expect(page.getByTestId('login-email')).toHaveValue(u.email);
});

test('blocked role choice keeps the typed name and role', async ({ page }) => {
  const u = await createUser(null, '');
  await page.goto('/');
  await page.getByTestId('login-email').fill(u.email);
  await page.getByTestId('login-password').fill(u.password);
  await page.getByTestId('login-submit').click();
  await page.waitForURL('**/onboarding');
  await page.getByLabel('이름').fill('   '); // 공백만이라 DB가 막음
  await page.getByLabel('응시자').check();
  await page.getByRole('button', { name: '역할 정하기' }).click();
  await expect(page.getByText('막힘: 이름을')).toBeVisible();
  await expect(page.getByLabel('이름')).toHaveValue('   ');
  await expect(page.getByLabel('응시자')).toBeChecked();
});

test('github button leads to github.com authorization', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('login-github').click();
  await page.waitForURL(/github\.com/, { timeout: 20_000 });
  expect(new URL(page.url()).hostname).toBe('github.com');
});

test('user without profile is sent to onboarding, chooses role once', async ({ page }) => {
  const u = await createUser(null, '');
  await page.goto('/');
  await page.getByTestId('login-email').fill(u.email);
  await page.getByTestId('login-password').fill(u.password);
  await page.getByTestId('login-submit').click();
  await page.waitForURL('**/onboarding');
  await page.getByLabel('이름').fill('새응시자');
  await page.getByLabel('응시자').check();
  await page.getByRole('button', { name: '역할 정하기' }).click();
  await page.waitForURL((url) => url.pathname === '/');
  await expect(page.getByText('새응시자')).toBeVisible();
  await page.goto('/onboarding');
  await page.waitForURL((url) => url.pathname === '/');
});

test('callback ignores an outside next address', async ({ page }) => {
  const res = await page.request.get('/auth/callback?next=//evil.example.com', { maxRedirects: 0 });
  const loc = res.headers()['location'] ?? '';
  expect(loc).not.toContain('evil.example.com');
});
