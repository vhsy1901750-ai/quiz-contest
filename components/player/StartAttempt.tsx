// 2026-12-07 23:01 KST
'use client';

import { useState, useTransition } from 'react';
import ResultBox from '@/components/ResultBox';
import { startAttempt } from '@/app/contests/[id]/actions';

export default function StartAttempt({ contestId }: { contestId: string }) {
  const [result, setResult] = useState('');
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-2">
      <p className="text-sm">응시는 한 번만 할 수 있고, 시작하면 5분 안에 내야 합니다. 시작한 뒤에는 다시 시작할 수 없습니다.</p>
      <button
        data-testid="start-attempt"
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await startAttempt(contestId);
            if (r) setResult(r.result);
          })
        }
        className="rounded bg-black px-4 py-2 text-white"
      >
        응시 시작
      </button>
      <ResultBox text={result} />
    </div>
  );
}
