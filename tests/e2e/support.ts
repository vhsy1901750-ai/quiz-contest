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

export const SOURCE = '한라산은 남한에서 가장 높은 산이다.\n높이는 1947미터이다. 백록담은 한라산 정상의 화구호이다.';

/** admin으로 대회를 만든다. startsInMin이 음수면 이미 시작한 대회. approved개 승인 문항과 drafts개 초안을 넣는다. */
export async function createContest(
  setterId: string,
  o: { title?: string; startsInMin?: number; durationMin?: number; approved?: number; drafts?: number } = {},
): Promise<{ id: string; questionIds: string[] }> {
  const { title = '화면 시험 대회', startsInMin = 30, durationMin = 60, approved = 0, drafts = 0 } = o;
  const a = admin();
  const starts = new Date(Date.now() + startsInMin * 60_000);
  const { data: c, error } = await a
    .from('qz_contests')
    .insert({ setter_id: setterId, title, starts_at: starts.toISOString(), ends_at: new Date(starts.getTime() + durationMin * 60_000).toISOString() })
    .select('id')
    .single();
  if (error) throw error;
  await a.from('qz_contest_sources').insert({ contest_id: c.id, source_text: SOURCE });
  const rows = Array.from({ length: approved + drafts }, (_, i) => ({
    contest_id: c.id,
    body: `준비 문항 ${i + 1}`,
    choices: [`가${i}`, `나${i}`, `다${i}`, `라${i}`],
    correct_choice: (i % 4) + 1,
    approved: i < approved,
    evidence: '높이는 1947미터이다.',
    evidence_source: '시험 자료',
  }));
  let questionIds: string[] = [];
  if (rows.length) {
    const { data: qs, error: e2 } = await a.from('qz_questions').insert(rows).select('id');
    if (e2) throw e2;
    questionIds = qs!.map((q) => q.id);
  }
  return { id: c.id, questionIds };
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
