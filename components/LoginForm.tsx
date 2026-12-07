// 2026-12-07 22:36 KST
'use client';

import { useActionState, useState } from 'react';
import { loginAction, type LoginState } from '@/app/actions/auth';
import { createClient } from '@/lib/supabase/browser';

export default function LoginForm() {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, { error: '' });
  const [githubError, setGithubError] = useState('');

  async function github() {
    setGithubError('');
    const { error } = await createClient().auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setGithubError('깃허브 로그인을 시작하지 못했습니다.');
  }

  return (
    <section className="space-y-3 rounded border p-4">
      <h2 className="font-semibold">로그인</h2>
      <form action={formAction} className="space-y-2">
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
      {(state.error || githubError) && (
        <p role="alert" className="text-red-600">
          {state.error || githubError}
        </p>
      )}
    </section>
  );
}
