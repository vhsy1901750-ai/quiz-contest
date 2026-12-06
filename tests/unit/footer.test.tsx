// 2026-12-07 02:38 KST
import { afterEach, expect, test } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import Footer from '@/components/Footer';

afterEach(() => {
  cleanup();
  delete process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA;
});

test('footer shows build-sha (7 chars) and submitter', () => {
  process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA = 'abcdef1234567';
  render(<Footer />);
  expect(screen.getByTestId('build-sha').textContent).toBe('abcdef1');
  expect(screen.getByTestId('submitter').textContent).toBe('1939 박윤진');
});

test('footer falls back to "local" without sha', () => {
  render(<Footer />);
  expect(screen.getByTestId('build-sha').textContent).toBe('local');
});
