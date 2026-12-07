// 2026-12-07 03:26 KST
// 로그인 뒤 돌아갈 주소는 같은 사이트 안으로만(PRD R-35)
import { expect, test } from 'vitest';
import { safeNext } from '@/lib/safe-next';
import { resultFromError } from '@/lib/rpc';

test('same-site paths are kept', () => {
  expect(safeNext('/contests/1')).toBe('/contests/1');
  expect(safeNext('/')).toBe('/');
});

test('protocol-relative and backslash tricks fall back to /', () => {
  expect(safeNext('//evil.com')).toBe('/');
  expect(safeNext('/\\evil.com')).toBe('/');
  expect(safeNext('https://evil.com')).toBe('/');
  expect(safeNext('evil.com')).toBe('/');
  expect(safeNext(null)).toBe('/');
});

test('resultFromError keeps 막힘 messages and hides other errors', () => {
  expect(resultFromError({ message: '막힘: 이미 냈음' })).toBe('막힘: 이미 냈음');
  expect(resultFromError({ message: 'permission denied for table qz_questions' })).toBe('막힘: 요청을 처리하지 못했습니다.');
  expect(resultFromError(null)).toBe('막힘: 요청을 처리하지 못했습니다.');
});
