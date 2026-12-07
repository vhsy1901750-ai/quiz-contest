// 2026-12-07 22:29 KST
// 화면 시험 도우미: 시험 계정 만들기와 지우기(secret 키, 로컬 전용), 화면에서 로그인하기.
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';

export const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export type E2EUser = { id: string; email: string; password: string; name: string };
const created: string[] = [];

export async function createUser(role: 'setter' | 'player' | null, name: string): Promise<E2EUser> {
  const email = `qz-e2e-${randomUUID().slice(0, 8)}@example.com`;
  const password = `E-${randomUUID()}`;
  const a = admin();
  const { data, error } = await a.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  created.push(data.user!.id);
  if (role) {
    const { error: e2 } = await a.from('qz_profiles').insert({ user_id: data.user!.id, display_name: name, role });
    if (e2) throw e2;
  }
  return { id: data.user!.id, email, password, name };
}

export async function deleteUsers(): Promise<void> {
  const a = admin();
  while (created.length) await a.auth.admin.deleteUser(created.pop()!);
}

/** 한국 시각 datetime-local 값(YYYY-MM-DDTHH:mm). */
export function kstLocal(d: Date): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(d).replace(' ', 'T');
}

export async function login(page: Page, u: E2EUser): Promise<void> {
  await page.goto('/');
  await page.getByTestId('login-email').fill(u.email);
  await page.getByTestId('login-password').fill(u.password);
  await page.getByTestId('login-submit').click();
  await page.getByTestId('logout').waitFor();
}
