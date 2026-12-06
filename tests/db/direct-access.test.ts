// 2026-12-07 02:41 KST
// publishable 키로 테이블에 직접 요청해 규칙 위반이 막히는지 확인한다(PRD R-28, R-30, R-33, R-34).
import { afterAll, beforeAll, expect, test } from 'vitest';
import { admin, anon, cleanupUsers, expectNoRows, makeStartedContest, makeUser, type TestUser } from './helpers';

let setter: TestUser;
let player: TestUser;
let other: TestUser;
let contestId: string;
let attemptId: string;

beforeAll(async () => {
  setter = await makeUser('setter');
  player = await makeUser('player');
  other = await makeUser('player');
  ({ contestId } = await makeStartedContest(setter.id));
  const { data, error } = await admin()
    .from('qz_attempts')
    .insert({ contest_id: contestId, player_id: other.id, question_order: [], score: 3, submitted_at: new Date().toISOString(), is_late: false })
    .select('id')
    .single();
  if (error) throw error;
  attemptId = data.id;
});
afterAll(cleanupUsers);

test('anon can list contests', async () => {
  const { data, error } = await anon().from('qz_contests').select('id, title').eq('id', contestId);
  expect(error).toBeNull();
  expect(data).toHaveLength(1);
});

test('anon cannot read questions', async () => {
  expectNoRows(await anon().from('qz_questions').select('*').eq('contest_id', contestId));
});

test('player cannot read correct_choice', async () => {
  expectNoRows(await player.client.from('qz_questions').select('correct_choice').eq('contest_id', contestId));
});

test('setter cannot read questions table directly either (only via functions)', async () => {
  expectNoRows(await setter.client.from('qz_questions').select('correct_choice').eq('contest_id', contestId));
});

test('nobody can read contest sources directly', async () => {
  expectNoRows(await anon().from('qz_contest_sources').select('*'));
  expectNoRows(await player.client.from('qz_contest_sources').select('*'));
  expectNoRows(await setter.client.from('qz_contest_sources').select('*'));
});

test('player cannot insert attempt directly', async () => {
  const { error } = await player.client
    .from('qz_attempts')
    .insert({ contest_id: contestId, player_id: player.id, question_order: [] });
  expect(error).not.toBeNull();
});

test('player cannot update own score', async () => {
  await other.client.from('qz_attempts').update({ score: 99 }).eq('id', attemptId);
  const { data } = await admin().from('qz_attempts').select('score').eq('id', attemptId).single();
  expect(data!.score).toBe(3);
});

test('player cannot insert responses directly', async () => {
  const { error } = await other.client.from('qz_responses').insert({ attempt_id: attemptId, question_id: attemptId, choice: 1 });
  expect(error).not.toBeNull();
});

test('user cannot update own role', async () => {
  await player.client.from('qz_profiles').update({ role: 'setter' }).eq('user_id', player.id);
  const { data } = await admin().from('qz_profiles').select('role').eq('user_id', player.id).single();
  expect(data!.role).toBe('player');
});

test('user cannot insert a profile directly', async () => {
  const fresh = await makeUser(null);
  const { error } = await fresh.client.from('qz_profiles').insert({ user_id: fresh.id, display_name: '가짜', role: 'setter' });
  expect(error).not.toBeNull();
});

test('setter cannot insert or update contests directly', async () => {
  const { error } = await setter.client.from('qz_contests').insert({
    setter_id: setter.id, title: '직접', starts_at: new Date(Date.now() - 60_000).toISOString(), ends_at: new Date(Date.now() + 3_600_000).toISOString(),
  });
  expect(error).not.toBeNull();
  await setter.client.from('qz_contests').update({ title: '바뀜' }).eq('id', contestId);
  const { data } = await admin().from('qz_contests').select('title').eq('id', contestId).single();
  expect(data!.title).toBe('시험 대회');
});

test('player reads only own profile and attempts', async () => {
  const profiles = await player.client.from('qz_profiles').select('user_id');
  expect(profiles.data?.map((p) => p.user_id)).toEqual([player.id]);
  expectNoRows(await player.client.from('qz_attempts').select('id').eq('id', attemptId));
  expectNoRows(await player.client.from('qz_responses').select('*').eq('attempt_id', attemptId));
});

test('anon cannot read profiles (emails, names) or attempts', async () => {
  expectNoRows(await anon().from('qz_profiles').select('*'));
  expectNoRows(await anon().from('qz_attempts').select('*'));
});
