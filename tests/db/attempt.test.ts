// 2026-12-07 03:20 KST
// 응시 시작, 이탈 기록, 제출(PRD R-04, R-10, R-14~R-23)
import { afterAll, beforeAll, expect, test } from 'vitest';
import { admin, cleanupUsers, expectBlocked, makeStartedContest, makeUser, type TestUser } from './helpers';

let setter: TestUser;

beforeAll(async () => {
  setter = await makeUser('setter');
});
afterAll(cleanupUsers);

const start = (u: TestUser, contestId: string) => u.client.rpc('qz_start_attempt', { p_contest_id: contestId });
const submit = (u: TestUser, attemptId: string, answers: Record<string, number>) =>
  u.client.rpc('qz_submit_attempt', { p_attempt_id: attemptId, p_answers: answers });

async function started(u: TestUser, contestId: string): Promise<string> {
  const { data, error } = await start(u, contestId);
  if (error) throw error;
  return data as string;
}
const moveStart = (attemptId: string, secondsAgo: number) =>
  admin().from('qz_attempts').update({ started_at: new Date(Date.now() - secondsAgo * 1000).toISOString() }).eq('id', attemptId);

test('setter cannot start attempt', async () => {
  const { contestId } = await makeStartedContest(setter.id);
  expectBlocked(await start(setter, contestId));
});

test('cannot start before start time or after end time', async () => {
  const p = await makeUser('player');
  const { contestId: future } = await makeStartedContest(setter.id, { startedMinutesAgo: -10 });
  expectBlocked(await start(p, future));
  const { contestId: ended } = await makeStartedContest(setter.id, { startedMinutesAgo: 70, durationMinutes: 60 });
  expectBlocked(await start(p, ended));
});

test('cannot start with 4 or 21 approved questions', async () => {
  const p = await makeUser('player');
  const { contestId: four } = await makeStartedContest(setter.id, { approved: 4, drafts: 3 });
  expectBlocked(await start(p, four));
  const { contestId: many } = await makeStartedContest(setter.id, { approved: 21 });
  expectBlocked(await start(p, many));
});

test('second start blocked even without submit', async () => {
  const p = await makeUser('player');
  const { contestId } = await makeStartedContest(setter.id);
  await started(p, contestId);
  expectBlocked(await start(p, contestId));
});

test('concurrent double start: exactly one succeeds', async () => {
  const p = await makeUser('player');
  const { contestId } = await makeStartedContest(setter.id);
  const results = await Promise.all([start(p, contestId), start(p, contestId)]);
  expect(results.filter((r) => r.error === null)).toHaveLength(1);
  const { data } = await admin().from('qz_attempts').select('id').eq('contest_id', contestId).eq('player_id', p.id);
  expect(data).toHaveLength(1);
});

test('question_order holds every approved question once with a permutation of 1..4', async () => {
  const p = await makeUser('player');
  const { contestId, questionIds } = await makeStartedContest(setter.id, { approved: 6, drafts: 2 });
  const id = await started(p, contestId);
  const { data } = await admin().from('qz_attempts').select('question_order').eq('id', id).single();
  const order = data!.question_order as { question_id: string; choice_order: number[] }[];
  expect(order.map((o) => o.question_id).sort()).toEqual([...questionIds].sort());
  for (const o of order) expect([...o.choice_order].sort()).toEqual([1, 2, 3, 4]);
});

test('submit scores correct answers using original numbering and stores responses', async () => {
  const p = await makeUser('player');
  const { contestId, questionIds, correct } = await makeStartedContest(setter.id);
  const id = await started(p, contestId);
  const answers: Record<string, number> = {};
  questionIds.forEach((q, i) => (answers[q] = i < 3 ? correct[q] : (correct[q] % 4) + 1));
  const { data, error } = await submit(p, id, answers);
  expect(error).toBeNull();
  expect(data).toEqual([{ score: 3, is_late: false }]);
  const { data: rows } = await admin().from('qz_responses').select('question_id, choice').eq('attempt_id', id);
  expect(rows).toHaveLength(5);
  const { data: att } = await admin().from('qz_attempts').select('score, is_late, submitted_at').eq('id', id).single();
  expect(att!.score).toBe(3);
  expect(att!.submitted_at).not.toBeNull();
});

test('submit with blanks counts blanks as wrong', async () => {
  const p = await makeUser('player');
  const { contestId, questionIds, correct } = await makeStartedContest(setter.id);
  const id = await started(p, contestId);
  const { data } = await submit(p, id, { [questionIds[0]]: correct[questionIds[0]] });
  expect(data).toEqual([{ score: 1, is_late: false }]);
});

test('submit after 300s is late with score 0', async () => {
  const p = await makeUser('player');
  const { contestId, questionIds, correct } = await makeStartedContest(setter.id, { startedMinutesAgo: 10 });
  const id = await started(p, contestId);
  await moveStart(id, 301);
  const { data, error } = await submit(p, id, Object.fromEntries(questionIds.map((q) => [q, correct[q]])));
  expect(error).toBeNull();
  expect(data).toEqual([{ score: 0, is_late: true }]);
});

test('submit after contest end but within 300s is on time', async () => {
  const p = await makeUser('player');
  const { contestId, questionIds, correct } = await makeStartedContest(setter.id, { startedMinutesAgo: 5 });
  const id = await started(p, contestId);
  await moveStart(id, 120);
  await admin().from('qz_contests').update({ ends_at: new Date(Date.now() - 30_000).toISOString() }).eq('id', contestId);
  const { data } = await submit(p, id, Object.fromEntries(questionIds.map((q) => [q, correct[q]])));
  expect(data).toEqual([{ score: 5, is_late: false }]);
});

test('second submit blocked; concurrent double submit: one succeeds', async () => {
  const p = await makeUser('player');
  const { contestId, questionIds } = await makeStartedContest(setter.id);
  const id = await started(p, contestId);
  const results = await Promise.all([submit(p, id, { [questionIds[0]]: 1 }), submit(p, id, { [questionIds[0]]: 2 })]);
  expect(results.filter((r) => r.error === null)).toHaveLength(1);
  expectBlocked(await submit(p, id, { [questionIds[0]]: 3 }));
  const { data } = await admin().from('qz_responses').select('choice').eq('attempt_id', id);
  expect(data).toHaveLength(1);
});

test('submit with question not in attempt or choice 5 is blocked', async () => {
  const p = await makeUser('player');
  const { contestId, questionIds } = await makeStartedContest(setter.id);
  const { questionIds: otherQs } = await makeStartedContest(setter.id);
  const id = await started(p, contestId);
  expectBlocked(await submit(p, id, { [otherQs[0]]: 1 }));
  expectBlocked(await submit(p, id, { [questionIds[0]]: 5 }));
  expectBlocked(await submit(p, id, { 'not-a-uuid': 1 }));
  const { data } = await admin().from('qz_attempts').select('submitted_at').eq('id', id).single();
  expect(data!.submitted_at).toBeNull();
});

test('other player cannot submit or record leave on my attempt', async () => {
  const p = await makeUser('player');
  const thief = await makeUser('player');
  const { contestId, questionIds } = await makeStartedContest(setter.id);
  const id = await started(p, contestId);
  expectBlocked(await submit(thief, id, { [questionIds[0]]: 1 }));
  expectBlocked(await thief.client.rpc('qz_record_leave', { p_attempt_id: id }));
  expectBlocked(await setter.client.rpc('qz_record_leave', { p_attempt_id: id }));
});

test('record_leave increments until submit, then blocked', async () => {
  const p = await makeUser('player');
  const { contestId } = await makeStartedContest(setter.id);
  const id = await started(p, contestId);
  expect((await p.client.rpc('qz_record_leave', { p_attempt_id: id })).data).toBe(1);
  expect((await p.client.rpc('qz_record_leave', { p_attempt_id: id })).data).toBe(2);
  await submit(p, id, {});
  expectBlocked(await p.client.rpc('qz_record_leave', { p_attempt_id: id }));
  const { data } = await admin().from('qz_attempts').select('leave_count').eq('id', id).single();
  expect(data!.leave_count).toBe(2);
});
