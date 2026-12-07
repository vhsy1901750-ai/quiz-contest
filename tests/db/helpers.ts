// 2026-12-07 02:41 KST
// DB 시험 도우미. 상태 준비는 secret 키(admin)로 하고, 공격은 반드시 일반 사용자 클라이언트로 보낸다.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

export const admin = (): SupabaseClient => createClient(url(), process.env.SUPABASE_SECRET_KEY!, opts);
export const anon = (): SupabaseClient => createClient(url(), process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, opts);

export type TestUser = { id: string; email: string; password: string; client: SupabaseClient };

const created: string[] = [];
let counter = 0;

export async function signedIn(email: string, password: string): Promise<SupabaseClient> {
  const c = anon();
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return c;
}

/**
 * role이 null이면 프로필 없이 만든다(역할 고르기 전 상태).
 * signIn=false면 로그인하지 않는다(Auth 로그인 횟수 제한을 아끼려고. client는 비로그인 상태).
 */
export async function makeUser(role: 'setter' | 'player' | null, name?: string, signIn = true): Promise<TestUser> {
  counter += 1;
  const email = `qz-test-${randomUUID().slice(0, 8)}@example.com`;
  const password = `T-${randomUUID()}`;
  const a = admin();
  const { data, error } = await a.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const id = data.user!.id;
  created.push(id);
  if (role) {
    const display = name ?? (role === 'setter' ? `시험출제자${counter}` : `시험응시자${counter}`);
    const { error: e2 } = await a.from('qz_profiles').insert({ user_id: id, display_name: display, role });
    if (e2) throw e2;
  }
  return { id, email, password, client: signIn ? await signedIn(email, password) : anon() };
}

export const SOURCE =
  '한라산은 남한에서 가장 높은 산이다.\n높이는 1947미터이다. 백록담은 한라산 정상의 화구호이다.';

/** 시작 시각이 이미 지난(진행 중) 대회를 admin으로 직접 만든다. */
export async function makeStartedContest(
  setterId: string,
  o: { approved?: number; drafts?: number; startedMinutesAgo?: number; durationMinutes?: number } = {},
): Promise<{ contestId: string; questionIds: string[]; correct: Record<string, number> }> {
  const { approved = 5, drafts = 0, startedMinutesAgo = 1, durationMinutes = 60 } = o;
  const a = admin();
  const starts = new Date(Date.now() - startedMinutesAgo * 60_000);
  const ends = new Date(starts.getTime() + durationMinutes * 60_000);
  const { data: c, error } = await a
    .from('qz_contests')
    .insert({ setter_id: setterId, title: '시험 대회', starts_at: starts.toISOString(), ends_at: ends.toISOString() })
    .select('id')
    .single();
  if (error) throw error;
  await a.from('qz_contest_sources').insert({ contest_id: c.id, source_text: SOURCE });
  const rows = Array.from({ length: approved + drafts }, (_, i) => ({
    contest_id: c.id,
    body: `문항 ${i + 1}`,
    choices: [`가${i}`, `나${i}`, `다${i}`, `라${i}`],
    correct_choice: (i % 4) + 1,
    approved: i < approved,
    evidence: '높이는 1947미터이다.',
    evidence_source: '시험 자료',
  }));
  const { data: qs, error: e2 } = await a.from('qz_questions').insert(rows).select('id, correct_choice, approved');
  if (e2) throw e2;
  const approvedQs = qs!.filter((q) => q.approved);
  return {
    contestId: c.id,
    questionIds: approvedQs.map((q) => q.id),
    correct: Object.fromEntries(approvedQs.map((q) => [q.id, q.correct_choice])),
  };
}

export async function cleanupUsers(): Promise<void> {
  const a = admin();
  while (created.length) await a.auth.admin.deleteUser(created.pop()!);
}

/** 직접 요청이 막혔음을 확인: 오류가 나거나 행이 하나도 없어야 한다. */
export function expectNoRows(res: { data: unknown; error: unknown }): void {
  if (res.error) return;
  expect(res.data ?? []).toHaveLength(0);
}

/** DB 함수가 「막힘」으로 거절했는지 확인. */
export function expectBlocked(res: { error: { message?: string } | null }): void {
  expect(res.error, '막혀야 하는데 성공함').not.toBeNull();
  expect(res.error!.message).toMatch(/^막힘/);
}
