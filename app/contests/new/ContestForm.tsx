// 2026-12-07 22:48 KST
'use client';

import { useState, useTransition, type FormEvent } from 'react';
import ResultBox from '@/components/ResultBox';
import { createContestAction } from './actions';

export default function ContestForm() {
  const [result, setResult] = useState('');
  const [pending, startTransition] = useTransition();

  // <form action>을 쓰면 React가 제출 뒤 입력 칸을 비운다. 막혔을 때 입력값을 지키려고 onSubmit으로 보낸다.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const r = await createContestAction({ result: '' }, fd);
      if (r) setResult(r.result);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label className="block">
        대회 이름
        <input data-testid="contest-title" name="title" required maxLength={100} className="ml-2 w-80 border px-2 py-1" />
      </label>
      <label className="block">
        시작 시각(한국 시각)
        <input data-testid="contest-starts" name="starts_at" type="datetime-local" required className="ml-2 border px-2 py-1" />
      </label>
      <label className="block">
        종료 시각(한국 시각)
        <input data-testid="contest-ends" name="ends_at" type="datetime-local" required className="ml-2 border px-2 py-1" />
      </label>
      <p className="text-sm text-gray-600">대회 길이는 6분 이상 24시간 이하입니다. 시작한 뒤에는 문항과 시각을 고칠 수 없습니다.</p>
      <label className="block">
        대회 자료(문항의 근거가 될 글. 나중에 대회 화면에서도 넣을 수 있습니다)
        <textarea data-testid="source-text" name="source_text" rows={6} maxLength={20000} className="mt-1 w-full border p-2" />
      </label>
      <button data-testid="contest-save" type="submit" disabled={pending} className="rounded bg-black px-3 py-1 text-white">
        대회 저장
      </button>
      <ResultBox text={result} />
    </form>
  );
}
