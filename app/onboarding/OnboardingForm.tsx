// 2026-12-07 22:36 KST
'use client';

import { useActionState } from 'react';
import { chooseRoleAction, type OnboardingState } from './actions';

export default function OnboardingForm() {
  const [state, formAction, pending] = useActionState<OnboardingState, FormData>(chooseRoleAction, { error: '' });
  return (
    <form action={formAction} className="space-y-3">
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
      {state.error && (
        <p role="alert" className="text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
