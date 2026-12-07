// 2026-12-07 03:26 KST
// 시각 칸 입력을 한국 시각으로 해석(PRD R-06). npm run test:unit은 TZ=UTC로 돈다(Vercel과 같음).
import { expect, test } from 'vitest';
import { formatKst, parseKstInput } from '@/lib/time';

test('runs under UTC like Vercel', () => {
  expect(new Date('2026-12-15T09:00').getTimezoneOffset()).toBe(0);
});

test('datetime-local without seconds is read as KST', () => {
  expect(parseKstInput('2026-12-15T09:00')?.toISOString()).toBe('2026-12-15T00:00:00.000Z');
});

test('datetime-local with seconds is read as KST', () => {
  expect(parseKstInput('2026-12-15T09:00:30')?.toISOString()).toBe('2026-12-15T00:00:30.000Z');
});

test('value with +09:00 offset is kept', () => {
  expect(parseKstInput('2026-12-15T09:00:00+09:00')?.toISOString()).toBe('2026-12-15T00:00:00.000Z');
});

test('value with Z offset is kept', () => {
  expect(parseKstInput('2026-12-15T00:00:00Z')?.toISOString()).toBe('2026-12-15T00:00:00.000Z');
});

test('surrounding spaces are ignored', () => {
  expect(parseKstInput(' 2026-12-15T09:00 ')?.toISOString()).toBe('2026-12-15T00:00:00.000Z');
});

test('other formats and impossible dates are rejected', () => {
  expect(parseKstInput('12/15 9시')).toBeNull();
  expect(parseKstInput('')).toBeNull();
  expect(parseKstInput('2026-13-40T09:00')).toBeNull();
  expect(parseKstInput('2026-02-30T09:00')).toBeNull();
});

test('formatKst shows Korean time', () => {
  expect(formatKst('2026-12-15T00:00:00.000Z')).toContain('9:00');
  expect(formatKst('2026-12-15T00:00:00.000Z')).toContain('12');
});
