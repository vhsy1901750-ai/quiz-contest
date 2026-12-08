// 2026-12-07 22:36 KST
'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { loginAction } from '@/app/actions/auth';
import { createClient } from '@/lib/supabase/browser';

export default function LoginForm() {
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  // <form action>을 쓰면 React가 제출 뒤 입력 칸을 비운다. 로그인에 실패해도 이메일을 지키려고 onSubmit으로 보낸다.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError('');
    startTransition(async () => {
      const r = await loginAction({ error: '' }, fd);
      if (r) setError(r.error);
    });
  }

  async function github() {
    setError('');
    const { error: e } = await createClient().auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (e) setError('깃허브 로그인을 시작하지 못했습니다.');
  }

  return (
    <section className="space-y-3 rounded border p-4">
      <h2 className="font-semibold">로그인</h2>
      <form onSubmit={onSubmit} className="space-y-2">
        <label className="block">
          이메일
          <input data-testid="login-email" name="email" type="email" required className="ml-2 border px-2 py-1" />
        </label>
        <label className="block">
          비밀번호
          <input data-testid="login-password" name="password" type="password" required className="ml-2 border px-2 py-1" />
        </label>
        <button data-testid="login-submit" type="submit" disabled={pending} className="rounded bg-black px-3 py-1 text-white">
          로그인
        </button>
      </form>
      <button data-testid="login-github" type="button" onClick={github} className="rounded border px-3 py-1">
        깃허브로 로그인
      </button>
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}
