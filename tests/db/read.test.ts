// 2026-12-07 03:28 KST
// 읽기 함수(PRD R-22~R-27, R-33, R-34)
import { afterAll, beforeAll, expect, test } from 'vitest';
import { admin, anon, cleanupUsers, expectBlocked, makeStartedContest, makeUser, SOURCE, type TestUser } from './helpers';

let setter: TestUser;
let setter2: TestUser;

beforeAll(async () => {
  setter = await makeUser('setter');
  setter2 = await makeUser('setter');
});
afterAll(cleanupUsers);

const ago = (sec: number) => new Date(Date.now() - sec * 1000).toISOString();

async function insertAttempt(contestId: string, playerId: string, o: { startedAgo: number; elapsed?: number; score?: number; late?: boolean }) {
  const started = Date.now() - o.startedAgo * 1000;
  const { error } = await admin().from('qz_attempts').insert({
    contest_id: contestId, player_id: playerId, question_order: [],
    started_at: new Date(started).toISOString(),
    submitted_at: o.elapsed === undefined ? null : new Date(started + o.elapsed * 1000).toISOString(),
    score: o.score ?? null, is_late: o.late ?? null,
  });
  if (error) throw error;
}

async function playAndSubmit(p: TestUser, contestId: string, answers: (qs: string[], correct: Record<string, number>) => Record<string, number>, qs: string[], correct: Record<string, number>) {
  const { data: id, error } = await p.client.rpc('qz_start_attempt', { p_contest_id: contestId });
  if (error) throw error;
  const r = await p.client.rpc('qz_submit_attempt', { p_attempt_id: id, p_answers: answers(qs, correct) });
  if (r.error) throw r.error;
  return id as string;
}

test('leaderboard excludes late and unsubmitted, ties share rank (1,1,3), floor seconds', async () => {
  const { contestId } = await makeStartedContest(setter.id, { startedMinutesAgo: 30 });
  const [a, b, c, late, none] = await Promise.all(
    ['동점갑', '동점을', '셋째', '지각자', '미제출'].map((n) => makeUser('player', n)),
  );
  await insertAttempt(contestId, a.id, { startedAgo: 600, elapsed: 100.2, score: 5, late: false });
  await insertAttempt(contestId, b.id, { startedAgo: 600, elapsed: 100.9, score: 5, late: false });
  await insertAttempt(contestId, c.id, { startedAgo: 600, elapsed: 50, score: 4, late: false });
  await insertAttempt(contestId, late.id, { startedAgo: 600, elapsed: 400, score: 0, late: true });
  await insertAttempt(contestId, none.id, { startedAgo: 600 });
  const { data, error } = await anon().rpc('qz_leaderboard', { p_contest_id: contestId });
  expect(error).toBeNull();
  const rows = (data as { rank: number; display_name: string; score: number; elapsed: number }[])
    .map((r) => ({ ...r, rank: Number(r.rank) }))
    .sort((x, y) => x.rank - y.rank || x.display_name.localeCompare(y.display_name));
  expect(rows).toEqual([
    { rank: 1, display_name: '동점갑', score: 5, elapsed: 100 },
    { rank: 1, display_name: '동점을', score: 5, elapsed: 100 },
    { rank: 3, display_name: '셋째', score: 4, elapsed: 50 },
  ]);
});

test('leaderboard: higher score first, then shorter time', async () => {
  const { contestId } = await makeStartedContest(setter.id, { startedMinutesAgo: 30 });
  const [fast, slow] = await Promise.all([makeUser('player', '빠름'), makeUser('player', '느림')]);
  await insertAttempt(contestId, slow.id, { startedAgo: 600, elapsed: 200, score: 3, late: false });
  await insertAttempt(contestId, fast.id, { startedAgo: 600, elapsed: 30, score: 3, late: false });
  const { data } = await anon().rpc('qz_leaderboard', { p_contest_id: contestId });
  expect((data as { display_name: string; rank: number }[]).map((r) => [r.display_name, Number(r.rank)])).toEqual([['빠름', 1], ['느림', 2]]);
});

test('leaderboard has only rank, display_name, score, elapsed', async () => {
  const { contestId } = await makeStartedContest(setter.id);
  const p = await makeUser('player');
  await insertAttempt(contestId, p.id, { startedAgo: 100, elapsed: 10, score: 1, late: false });
  const { data } = await anon().rpc('qz_leaderboard', { p_contest_id: contestId });
  expect(Object.keys((data as object[])[0]).sort()).toEqual(['display_name', 'elapsed', 'rank', 'score']);
});

test('my_result hides correct answers before reveal and shows them after', async () => {
  const p = await makeUser('player');
  const { contestId, questionIds, correct } = await makeStartedContest(setter.id, { startedMinutesAgo: 10 });
  await playAndSubmit(p, contestId, (qs, c) => ({ [qs[0]]: c[qs[0]], [qs[1]]: (c[qs[1]] % 4) + 1 }), questionIds, correct);

  const before = (await p.client.rpc('qz_my_result', { p_contest_id: contestId })).data;
  expect(before.revealed).toBe(false);
  expect(before.score).toBe(1);
  expect(before.is_late).toBe(false);
  expect(before.rows).toHaveLength(5);
  for (const r of before.rows) expect(r.correct_choice_text).toBeNull();
  expect(before.rows.filter((r: { my_choice_text: string | null }) => r.my_choice_text !== null)).toHaveLength(2);
  expect(JSON.stringify(before)).not.toMatch(/correct_choice"\s*:\s*\d/);

  await admin().from('qz_contests').update({ starts_at: ago(70 * 60), ends_at: ago(6 * 60) }).eq('id', contestId);
  const after = (await p.client.rpc('qz_my_result', { p_contest_id: contestId })).data;
  expect(after.revealed).toBe(true);
  for (const r of after.rows) expect(typeof r.correct_choice_text).toBe('string');
});

test('my_result is null for a player who did not attempt, blocked for anon', async () => {
  const p = await makeUser('player');
  const { contestId } = await makeStartedContest(setter.id);
  expect((await p.client.rpc('qz_my_result', { p_contest_id: contestId })).data).toBeNull();
  expect((await anon().rpc('qz_my_result', { p_contest_id: contestId })).error).not.toBeNull();
});

test('my_result returns only my own attempt', async () => {
  const p = await makeUser('player');
  const other = await makeUser('player');
  const { contestId, questionIds, correct } = await makeStartedContest(setter.id);
  await playAndSubmit(p, contestId, () => ({}), questionIds, correct);
  expect((await other.client.rpc('qz_my_result', { p_contest_id: contestId })).data).toBeNull();
});

test('attempt_view lists shuffled questions without correct answers', async () => {
  const p = await makeUser('player');
  const { contestId } = await makeStartedContest(setter.id);
  const { data: id } = await p.client.rpc('qz_start_attempt', { p_contest_id: contestId });
  const { data, error } = await p.client.rpc('qz_attempt_view', { p_attempt_id: id });
  expect(error).toBeNull();
  expect(JSON.stringify(data)).not.toContain('correct');
  expect(JSON.stringify(data)).not.toContain('evidence');
  expect(data.questions).toHaveLength(5);
  const { data: att } = await admin().from('qz_attempts').select('question_order').eq('id', id).single();
  const order = att!.question_order as { question_id: string; choice_order: number[] }[];
  data.questions.forEach((q: { question_id: string; choices: { choice: number }[] }, i: number) => {
    expect(q.question_id).toBe(order[i].question_id);
    expect(q.choices.map((c) => c.choice)).toEqual(order[i].choice_order);
  });
  expect(data.submitted_at).toBeNull();
  expect(new Date(data.deadline).getTime() - new Date(data.started_at).getTime()).toBe(300_000);
  expect(typeof data.server_now).toBe('string');
});

test('attempt_view of another player is blocked', async () => {
  const p = await makeUser('player');
  const other = await makeUser('player');
  const { contestId } = await makeStartedContest(setter.id);
  const { data: id } = await p.client.rpc('qz_start_attempt', { p_contest_id: contestId });
  expectBlocked(await other.client.rpc('qz_attempt_view', { p_attempt_id: id }));
  expectBlocked(await setter.client.rpc('qz_attempt_view', { p_attempt_id: id }));
});

test('setter_questions and get_source: owner only', async () => {
  const p = await makeUser('player');
  const { contestId } = await makeStartedContest(setter.id, { approved: 5, drafts: 1 });
  const own = await setter.client.rpc('qz_setter_questions', { p_contest_id: contestId });
  expect(own.error).toBeNull();
  expect(own.data).toHaveLength(6);
  expect(own.data[0]).toHaveProperty('correct_choice');
  expect((await setter.client.rpc('qz_get_source', { p_contest_id: contestId })).data).toBe(SOURCE);
  for (const u of [setter2, p]) {
    expectBlocked(await u.client.rpc('qz_setter_questions', { p_contest_id: contestId }));
    expectBlocked(await u.client.rpc('qz_get_source', { p_contest_id: contestId }));
  }
  expect((await anon().rpc('qz_get_source', { p_contest_id: contestId })).error).not.toBeNull();
});

test('setter_attempts shows leave_count to owner only, without emails', async () => {
  const p = await makeUser('player', '이탈자');
  const { contestId } = await makeStartedContest(setter.id);
  const { data: id } = await p.client.rpc('qz_start_attempt', { p_contest_id: contestId });
  await p.client.rpc('qz_record_leave', { p_attempt_id: id });
  const { data, error } = await setter.client.rpc('qz_setter_attempts', { p_contest_id: contestId });
  expect(error).toBeNull();
  expect(data).toHaveLength(1);
  expect(data[0].display_name).toBe('이탈자');
  expect(data[0].leave_count).toBe(1);
  expect(JSON.stringify(data)).not.toContain('@');
  expectBlocked(await setter2.client.rpc('qz_setter_attempts', { p_contest_id: contestId }));
  expectBlocked(await p.client.rpc('qz_setter_attempts', { p_contest_id: contestId }));
});
