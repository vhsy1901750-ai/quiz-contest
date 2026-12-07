// 2026-12-07 22:29 KST
// BASE_URL이 없으면 로컬 개발 서버(3000)를 띄워 시험한다. 배포 앱은 BASE_URL=https://quiz-contest-sage.vercel.app
import { defineConfig } from '@playwright/test';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });

const baseURL = process.env.BASE_URL ?? 'http://localhost:3000';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL, locale: 'ko-KR', timezoneId: 'Asia/Seoul', trace: 'retain-on-failure' },
  webServer: process.env.BASE_URL
    ? undefined
    : { command: 'npm run dev', url: 'http://localhost:3000', reuseExistingServer: true, timeout: 120_000 },
});
