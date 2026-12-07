// 2026-12-07 22:52 KST
// AI 초안 응답 해석과 실패 처리(PRD R-13, 강의 6장 실패 처리)
import { expect, test } from 'vitest';
import { generateDrafts, parseDrafts } from '@/lib/ai';

const good = {
  body: '한라산의 높이는?',
  choices: ['1947미터', '1950미터', '1708미터', '2000미터'],
  correct_choice: 1,
  criterion: '',
  evidence: '높이는 1947미터이다.',
};

test('parseDrafts keeps valid items and drops ones with 3 choices or bad correct', () => {
  const raw = JSON.stringify({
    questions: [good, { ...good, choices: ['a', 'b', 'c'] }, { ...good, correct_choice: 5 }, { ...good, body: '' }],
  });
  expect(parseDrafts(raw)).toEqual([good]);
});

test('parseDrafts accepts a bare array and JSON wrapped in ```json fences', () => {
  expect(parseDrafts(JSON.stringify([good]))).toHaveLength(1);
  expect(parseDrafts('```json\n' + JSON.stringify({ questions: [good] }) + '\n```')).toHaveLength(1);
});

test('parseDrafts returns [] for non-JSON', () => {
  expect(parseDrafts('죄송합니다. 만들 수 없습니다.')).toEqual([]);
});

test('parseDrafts fills missing criterion and evidence with empty text and caps at 10', () => {
  const bare = { body: good.body, choices: good.choices, correct_choice: good.correct_choice };
  const many = Array.from({ length: 12 }, () => bare);
  const out = parseDrafts(JSON.stringify(many));
  expect(out).toHaveLength(10);
  expect(out[0]).toEqual({ ...bare, criterion: '', evidence: '' });
});

const okFetch = (content: string): typeof fetch =>
  (async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 })) as unknown as typeof fetch;

test('generateDrafts returns drafts from the model reply', async () => {
  const out = await generateDrafts('자료', { apiKey: 'k', model: 'm', fetchImpl: okFetch(JSON.stringify({ questions: [good] })) });
  expect(out).toEqual([good]);
});

test('generateDrafts throws when API key missing', async () => {
  await expect(generateDrafts('자료', { apiKey: '', model: 'm', fetchImpl: okFetch('[]') })).rejects.toThrow();
});

test('generateDrafts throws on HTTP 500', async () => {
  const f = (async () => new Response('err', { status: 500 })) as unknown as typeof fetch;
  await expect(generateDrafts('자료', { apiKey: 'k', model: 'm', fetchImpl: f })).rejects.toThrow();
});

test('generateDrafts throws on timeout', async () => {
  const hang = ((_u: string, init?: RequestInit) =>
    new Promise((_r, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch;
  await expect(generateDrafts('자료', { apiKey: 'k', model: 'm', fetchImpl: hang, timeoutMs: 50 })).rejects.toThrow();
});

test('generateDrafts throws when reply has no usable draft', async () => {
  await expect(generateDrafts('자료', { apiKey: 'k', model: 'm', fetchImpl: okFetch('{"questions":[]}') })).rejects.toThrow();
});
