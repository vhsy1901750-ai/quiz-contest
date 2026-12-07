// 2026-12-07 03:16 KST
// 승인 규칙, 승인 취소, 수정, 삭제(PRD R-07, R-09, R-11)
import { afterAll, beforeAll, expect, test } from 'vitest';
import { admin, cleanupUsers, expectBlocked, makeStartedContest, makeUser, SOURCE, type TestUser } from './helpers';

let setter: TestUser;
let setter2: TestUser;
let contestId: string;

const inMin = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

const good = {
  p_body: '한라산의 높이는?',
  p_choices: ['1947미터', '1950미터', '1708미터', '2000미터'],
  p_correct_choice: 1,
  p_criterion: '',
  p_evidence: '높이는 1947미터이다.',
  p_evidence_source: '시험 자료',
};

async function add(over: Partial<typeof good> = {}, cid = contestId): Promise<string> {
  const { data, error } = await setter.client.rpc('qz_add_question', { p_contest_id: cid, ...good, ...over });
  if (error) throw error;
  return data as string;
}
const approve = (id: string, u = setter) => u.client.rpc('qz_approve_question', { p_question_id: id });
const isApproved = async (id: string) =>
  (await admin().from('qz_questions').select('approved').eq('id', id).single()).data!.approved;

beforeAll(async () => {
  setter = await makeUser('setter');
  setter2 = await makeUser('setter');
  const { data, error } = await setter.client.rpc('qz_create_contest', {
    p_title: '승인 시험', p_starts_at: inMin(60), p_ends_at: inMin(120), p_source_text: SOURCE,
  });
  if (error) throw error;
  contestId = data as string;
});
afterAll(cleanupUsers);

test('valid draft is approved', async () => {
  const id = await add();
  expect((await approve(id)).error).toBeNull();
  expect(await isApproved(id)).toBe(true);
});

test('superlative in body without criterion is blocked', async () => {
  const id = await add({ p_body: '남한에서 가장 높은 산은?', p_evidence: '한라산은 남한에서 가장 높은 산이다.' });
  expectBlocked(await approve(id));
  expect(await isApproved(id)).toBe(false);
});

test('superlative only in a choice without criterion is blocked', async () => {
  const id = await add({ p_choices: ['최고 높이 1947미터', '1950미터', '1708미터', '2000미터'] });
  expectBlocked(await approve(id));
});

test('superlative with criterion is approved', async () => {
  const id = await add({
    p_body: '남한에서 가장 높은 산은?',
    p_choices: ['한라산', '지리산', '설악산', '덕유산'],
    p_criterion: '해발 고도 기준, 2026년 국토지리정보원 자료',
    p_evidence: '한라산은 남한에서 가장 높은 산이다.',
  });
  expect((await approve(id)).error).toBeNull();
});

test('evidence not in source is blocked', async () => {
  const id = await add({ p_evidence: '한라산은 2000미터이다.' });
  expectBlocked(await approve(id));
});

test('empty evidence is blocked', async () => {
  const id = await add({ p_evidence: '' });
  expectBlocked(await approve(id));
});

test('evidence spanning a line break with different whitespace is approved', async () => {
  const id = await add({ p_evidence: '가장 높은 산이다.   높이는 1947미터이다.', p_criterion: '해발 고도 기준' });
  expect((await approve(id)).error).toBeNull();
});

test('empty evidence_source is blocked', async () => {
  const id = await add({ p_evidence_source: '   ' });
  expectBlocked(await approve(id));
});

test('duplicate choices (after trim) are blocked', async () => {
  const id = await add({ p_choices: ['A', 'B', 'A ', 'C'] });
  expectBlocked(await approve(id));
});

test('other setter cannot approve, unapprove, update or delete', async () => {
  const id = await add();
  expectBlocked(await approve(id, setter2));
  expectBlocked(await setter2.client.rpc('qz_delete_question', { p_question_id: id }));
  expectBlocked(await setter2.client.rpc('qz_update_question', { p_question_id: id, ...good, p_body: '남이 고침' }));
  await approve(id);
  expectBlocked(await setter2.client.rpc('qz_unapprove_question', { p_question_id: id }));
  expect(await isApproved(id)).toBe(true);
});

test('owner updates a draft; update of an approved question is blocked', async () => {
  const id = await add({ p_evidence_source: '' });
  expect((await setter.client.rpc('qz_update_question', { p_question_id: id, ...good, p_body: '고친 본문' })).error).toBeNull();
  const { data } = await admin().from('qz_questions').select('body, evidence_source').eq('id', id).single();
  expect(data).toEqual({ body: '고친 본문', evidence_source: '시험 자료' });
  await approve(id);
  expectBlocked(await setter.client.rpc('qz_update_question', { p_question_id: id, ...good, p_body: '승인 뒤 고침' }));
});

test('owner unapproves and deletes before start', async () => {
  const id = await add();
  await approve(id);
  expect((await setter.client.rpc('qz_unapprove_question', { p_question_id: id })).error).toBeNull();
  expect(await isApproved(id)).toBe(false);
  expect((await setter.client.rpc('qz_delete_question', { p_question_id: id })).error).toBeNull();
  const { data } = await admin().from('qz_questions').select('id').eq('id', id);
  expect(data).toHaveLength(0);
});

test('21st approval is blocked', async () => {
  const { data: cid } = await setter.client.rpc('qz_create_contest', {
    p_title: '20개 한도', p_starts_at: inMin(60), p_ends_at: inMin(120), p_source_text: SOURCE,
  });
  const ids: string[] = [];
  for (let i = 0; i < 21; i++) ids.push(await add({ p_body: `문항 ${i}` }, cid as string));
  for (let i = 0; i < 20; i++) expect((await approve(ids[i])).error).toBeNull();
  expectBlocked(await approve(ids[20]));
});

test('approve/unapprove/update/delete after start are blocked', async () => {
  const { contestId: started, questionIds } = await makeStartedContest(setter.id, { approved: 5, drafts: 1 });
  const { data: draft } = await admin().from('qz_questions').select('id').eq('contest_id', started).eq('approved', false).single();
  expectBlocked(await approve(draft!.id));
  expectBlocked(await setter.client.rpc('qz_unapprove_question', { p_question_id: questionIds[0] }));
  expectBlocked(await setter.client.rpc('qz_update_question', { p_question_id: draft!.id, ...good }));
  expectBlocked(await setter.client.rpc('qz_delete_question', { p_question_id: questionIds[0] }));
  expect(await isApproved(questionIds[0])).toBe(true);
});

// 보안 리뷰어 지적(2026-12-07) 재현 시험
test('review #1: saving a source that drops an approved question evidence is blocked', async () => {
  const { data: cid } = await setter.client.rpc('qz_create_contest', {
    p_title: '자료 바꾸기', p_starts_at: inMin(60), p_ends_at: inMin(120), p_source_text: SOURCE,
  });
  const id = await add({}, cid as string);
  expect((await approve(id)).error).toBeNull();
  expectBlocked(await setter.client.rpc('qz_save_source', { p_contest_id: cid, p_source_text: '전혀 다른 글' }));
  const { data } = await admin().from('qz_contest_sources').select('source_text').eq('contest_id', cid).single();
  expect(data!.source_text).toBe(SOURCE);
});

test('review #1: saving a source that still contains approved evidence is allowed', async () => {
  const { data: cid } = await setter.client.rpc('qz_create_contest', {
    p_title: '자료 늘리기', p_starts_at: inMin(60), p_ends_at: inMin(120), p_source_text: SOURCE,
  });
  await approve(await add({}, cid as string));
  expect((await setter.client.rpc('qz_save_source', { p_contest_id: cid, p_source_text: `${SOURCE}\n덧붙인 문장이다.` })).error).toBeNull();
});

test('review #2: zero-width characters do not count as filled criterion or evidence_source', async () => {
  const sup = await add({
    p_body: '남한에서 가장 높은 산은?', p_choices: ['한라산', '지리산', '설악산', '덕유산'],
    p_criterion: '​', p_evidence: '한라산은 남한에서 가장 높은 산이다.',
  });
  expectBlocked(await approve(sup));
  const src = await add({ p_evidence_source: '​﻿' });
  expectBlocked(await approve(src));
});

test('review #2: evidence shorter than 5 characters is blocked', async () => {
  const id = await add({ p_evidence: '이다.' });
  expectBlocked(await approve(id));
});

test('review #3: a contest holds at most 100 questions', async () => {
  const { data: cid } = await setter.client.rpc('qz_create_contest', {
    p_title: '문항 한도', p_starts_at: inMin(60), p_ends_at: inMin(120), p_source_text: SOURCE,
  });
  const rows = Array.from({ length: 100 }, (_, i) => ({
    contest_id: cid, body: `채움 ${i}`, choices: ['a', 'b', 'c', 'd'], correct_choice: 1,
  }));
  await admin().from('qz_questions').insert(rows);
  expectBlocked(await setter.client.rpc('qz_add_question', { p_contest_id: cid, ...good }));
});
