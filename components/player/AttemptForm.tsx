// 2026-12-07 23:01 KST
// 응시 화면: 문항 전체를 한 화면에 섞인 순서로 보인다. 제한 시간이 지나도 문항과 제출 단추를 남긴다(지각 제출).
// 화면 이탈(다른 탭이나 창)은 막지 않고, 돌아올 때까지 한 번으로 센다.
'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import ResultBox from '@/components/ResultBox';
import { recordLeave, submitAttempt } from '@/app/contests/[id]/actions';

export type AttemptView = {
  attempt_id: string;
  contest_id: string;
  contest_title: string;
  started_at: string;
  deadline: string;
  server_now: string;
  submitted_at: string | null;
  is_late: boolean | null;
  score: number | null;
  leave_count: number;
  questions: { question_id: string; body: string; choices: { choice: number; text: string }[] }[];
};

export default function AttemptForm({ view }: { view: AttemptView }) {
  const storageKey = `attempt:${view.attempt_id}`;
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [leaves, setLeaves] = useState(view.leave_count);
  const [submitted, setSubmitted] = useState(view.submitted_at !== null);
  const [result, setResult] = useState(
    view.submitted_at ? (view.is_late ? '지각: 이미 낸 답안입니다(0점).' : `제출: 이미 낸 답안입니다. 점수는 ${view.score}점입니다.`) : '',
  );
  const [remaining, setRemaining] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const away = useRef(false);

  // 고른 답 복원(새로 고침해도 남게)
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      // sessionStorage는 서버 렌더링 때 없으므로 하이드레이션 뒤에 읽어야 한다.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setAnswers(JSON.parse(saved));
    } catch {}
  }, [storageKey]);

  // 남은 시간: 서버 시각 기준
  useEffect(() => {
    const offset = new Date(view.server_now).getTime() - Date.now();
    const deadline = new Date(view.deadline).getTime();
    const tick = () => setRemaining(Math.max(0, Math.floor((deadline - (Date.now() + offset)) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [view.server_now, view.deadline]);

  // 화면 이탈 기록
  useEffect(() => {
    if (submitted) return;
    const leave = () => {
      if (away.current) return;
      away.current = true;
      recordLeave(view.attempt_id).then((n) => n !== null && setLeaves(n));
    };
    const back = () => {
      away.current = false;
    };
    const onVisibility = () => (document.visibilityState === 'hidden' ? leave() : back());
    window.addEventListener('blur', leave);
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', leave);
      window.removeEventListener('focus', back);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [submitted, view.attempt_id]);

  const choose = (qid: string, choice: number) => {
    const next = { ...answers, [qid]: choice };
    setAnswers(next);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  };

  const submit = () =>
    startTransition(async () => {
      const r = await submitAttempt(view.contest_id, view.attempt_id, answers);
      setResult(r.result);
      if (r.ok) {
        setSubmitted(true);
        try {
          sessionStorage.removeItem(storageKey);
        } catch {}
      }
    });

  const late = remaining === 0;
  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 space-y-1 rounded border bg-white p-3">
        {!submitted && (
          <p className={late ? 'font-semibold text-red-600' : 'font-semibold'}>
            {remaining === null
              ? '남은 시간 계산 중'
              : late
                ? '제한 시간 5분이 지났습니다. 지금 내면 지각으로 기록되고 0점입니다.'
                : `남은 시간 ${Math.floor(remaining / 60)}분 ${String(remaining % 60).padStart(2, '0')}초`}
          </p>
        )}
        <p className="text-sm">응시 화면을 {leaves}번 벗어났습니다. 이 횟수는 출제자에게 보입니다.</p>
      </div>

      <ResultBox text={result} />

      {submitted ? (
        <Link href={`/contests/${view.contest_id}`} className="underline">
          대회 화면에서 내 답안과 순위표 보기
        </Link>
      ) : (
        <>
          <ol className="space-y-4">
            {view.questions.map((q, i) => (
              <li key={q.question_id}>
                <fieldset data-testid="attempt-question" className="space-y-1 rounded border p-3">
                  <legend className="font-medium">
                    {i + 1}. {q.body}
                  </legend>
                  {q.choices.map((c) => (
                    <label key={c.choice} className="block">
                      <input
                        data-testid="answer-choice"
                        type="radio"
                        name={q.question_id}
                        value={c.choice}
                        checked={answers[q.question_id] === c.choice}
                        onChange={() => choose(q.question_id, c.choice)}
                        className="mr-2"
                      />
                      {c.text}
                    </label>
                  ))}
                </fieldset>
              </li>
            ))}
          </ol>
          <button data-testid="submit-answers" type="button" disabled={pending} onClick={submit} className="rounded bg-black px-4 py-2 text-white">
            답안 제출
          </button>
        </>
      )}
    </div>
  );
}
