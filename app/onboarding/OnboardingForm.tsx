// 2026-12-07 22:36 KST
'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { chooseRoleAction } from './actions';

export default function OnboardingForm() {
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  // <form action>은 제출 뒤 입력 칸을 비우므로, 막혔을 때 이름과 역할을 지키려고 onSubmit을 쓴다.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const r = await chooseRoleAction({ error: '' }, fd);
      if (r) setError(r.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block">
        이름
        <input name="display_name" required maxLength={40} className="ml-2 border px-2 py-1" />
      </label>
      <fieldset className="space-x-4">
        <legend>역할</legend>
        <label>
          <input type="radio" name="role" value="setter" required /> 출제자
        </label>
        <label>
          <input type="radio" name="role" value="player" /> 응시자
        </label>
      </fieldset>
      <button type="submit" disabled={pending} className="rounded bg-black px-3 py-1 text-white">
        역할 정하기
      </button>
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
    </form>
  );
}
