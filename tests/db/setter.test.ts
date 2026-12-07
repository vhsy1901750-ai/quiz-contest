// 2026-12-07 03:05 KST
// 프로필, 대회, 자료, 문항 추가 함수(PRD R-02~R-05, R-07, R-09, R-10)
import { afterAll, beforeAll, expect, test } from 'vitest';
import { admin, cleanupUsers, expectBlocked, makeStartedContest, makeUser, SOURCE, type TestUser } from './helpers';

let setter: TestUser;
let setter2: TestUser;
let player: TestUser;

const inMin = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
const plusMs = (iso: string, ms: number) => new Date(new Date(iso).getTime() + ms).toISOString();

const question = (contestId: string, over: Record<string, unknown> = {}) => ({
  p_contest_id: contestId,
  p_body: '한라산의 높이는?',
  p_choices: ['1947미터', '1950미터', '1708미터', '2000미터'],
  p_correct_choice: 1,
  p_criterion: '',
  p_evidence: '높이는 1947미터이다.',
  p_evidence_source: '시험 자료',
  ...over,
});

async function futureContest(u: TestUser): Promise<string> {
  const { data, error } = await u.client.rpc('qz_create_contest', {
    p_title: '미래 대회', p_starts_at: inMin(30), p_ends_at: inMin(90), p_source_text: SOURCE,
  });
  if (error) throw error;
  return data as string;
}

beforeAll(async () => {
  setter = await makeUser('setter');
  setter2 = await makeUser('setter');
  player = await makeUser('player');
});
afterAll(cleanupUsers);

test('profile can be created once, second call blocked', async () => {
  const u = await makeUser(null);
  const first = await u.client.rpc('qz_create_profile', { p_display_name: '시험사용자', p_role: 'player' });
  expect(first.error).toBeNull();
  expectBlocked(await u.client.rpc('qz_create_profile', { p_display_name: '시험사용자', p_role: 'setter' }));
  const { data } = await admin().from('qz_profiles').select('role').eq('user_id', u.id).single();
  expect(data!.role).toBe('player');
});

test('profile role must be setter or player', async () => {
  const u = await makeUser(null);
  expectBlocked(await u.client.rpc('qz_create_profile', { p_display_name: '시험사용자', p_role: 'admin' }));
});

test('anon cannot call setter functions', async () => {
  const { anon } = await import('./helpers');
  const r = await anon().rpc('qz_create_contest', { p_title: 'x', p_starts_at: inMin(30), p_ends_at: inMin(90), p_source_text: null });
  expect(r.error).not.toBeNull();
});

test('player cannot create contest', async () => {
  expectBlocked(await player.client.rpc('qz_create_contest', {
    p_title: '응시자 대회', p_starts_at: inMin(30), p_ends_at: inMin(90), p_source_text: null,
  }));
});

test('contest start must be in the future', async () => {
  expectBlocked(await setter.client.rpc('qz_create_contest', {
    p_title: '과거 대회', p_starts_at: inMin(-1), p_ends_at: inMin(60), p_source_text: null,
  }));
});

test('contest length 5m59s blocked, 6m ok, 24h ok, 24h+1s blocked', async () => {
  const s = inMin(30);
  const call = (ends: string) =>
    setter.client.rpc('qz_create_contest', { p_title: '길이', p_starts_at: s, p_ends_at: ends, p_source_text: null });
  expectBlocked(await call(plusMs(s, 359_000)));
  expect((await call(plusMs(s, 360_000))).error).toBeNull();
  expect((await call(plusMs(s, 86_400_000))).error).toBeNull();
  expectBlocked(await call(plusMs(s, 86_401_000)));
});

test('contest is created with source and setter as owner', async () => {
  const id = await futureContest(setter);
  const a = admin();
  const { data: c } = await a.from('qz_contests').select('setter_id').eq('id', id).single();
  expect(c!.setter_id).toBe(setter.id);
  const { data: s } = await a.from('qz_contest_sources').select('source_text').eq('contest_id', id).single();
  expect(s!.source_text).toBe(SOURCE);
});

test('owner saves source before start; other setter blocked', async () => {
  const id = await futureContest(setter);
  expect((await setter.client.rpc('qz_save_source', { p_contest_id: id, p_source_text: '새 자료' })).error).toBeNull();
  expectBlocked(await setter2.client.rpc('qz_save_source', { p_contest_id: id, p_source_text: '남의 자료' }));
  const { data } = await admin().from('qz_contest_sources').select('source_text').eq('contest_id', id).single();
  expect(data!.source_text).toBe('새 자료');
});

test('setter cannot add question to other setter contest', async () => {
  const id = await futureContest(setter);
  expectBlocked(await setter2.client.rpc('qz_add_question', question(id)));
  expectBlocked(await player.client.rpc('qz_add_question', question(id)));
});

test('cannot add question or save source after start', async () => {
  const { contestId } = await makeStartedContest(setter.id);
  expectBlocked(await setter.client.rpc('qz_add_question', question(contestId)));
  expectBlocked(await setter.client.rpc('qz_save_source', { p_contest_id: contestId, p_source_text: '바꿈' }));
});

test('added question is a draft', async () => {
  const id = await futureContest(setter);
  const { data: qid, error } = await setter.client.rpc('qz_add_question', question(id));
  expect(error).toBeNull();
  const { data } = await admin().from('qz_questions').select('approved, evidence, evidence_source').eq('id', qid).single();
  expect(data).toEqual({ approved: false, evidence: '높이는 1947미터이다.', evidence_source: '시험 자료' });
});

test('choices must be 4 and correct 1..4', async () => {
  const id = await futureContest(setter);
  expectBlocked(await setter.client.rpc('qz_add_question', question(id, { p_choices: ['a', 'b', 'c'] })));
  expectBlocked(await setter.client.rpc('qz_add_question', question(id, { p_choices: ['a', 'b', 'c', ''] })));
  expectBlocked(await setter.client.rpc('qz_add_question', question(id, { p_correct_choice: 5 })));
  expectBlocked(await setter.client.rpc('qz_add_question', question(id, { p_body: '   ' })));
});
