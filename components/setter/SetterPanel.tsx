// 2026-12-07 22:55 KST
// 대회 주인 출제자의 영역: 자료, 문항 넣기, 초안 카드와 승인. result는 이 영역에 1개만 둔다.
'use client';

import { useRef, useState, useTransition } from 'react';
import ResultBox from '@/components/ResultBox';
import {
  approveQuestion,
  deleteQuestion,
  saveQuestion,
  saveSource,
  unapproveQuestion,
  type ActionResult,
} from '@/app/contests/[id]/actions';

export type SetterQuestion = {
  id: string;
  body: string;
  choices: string[];
  correct_choice: number;
  approved: boolean;
  criterion: string;
  evidence: string;
  evidence_source: string;
};

type Props = {
  contestId: string;
  started: boolean;
  source: string;
  questions: SetterQuestion[];
  aiDraft?: (contestId: string) => Promise<ActionResult>;
};

export default function SetterPanel({ contestId, started, source, questions, aiDraft }: Props) {
  const [result, setResult] = useState('');
  const [editing, setEditing] = useState<SetterQuestion | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [pending, startTransition] = useTransition();
  const sourceRef = useRef<HTMLTextAreaElement>(null);

  const run = (fn: () => Promise<ActionResult>, onOk?: () => void) =>
    startTransition(async () => {
      const r = await fn();
      setResult(r.result);
      if (r.ok) onOk?.();
    });

  const drafts = questions.filter((q) => !q.approved);
  const approved = questions.filter((q) => q.approved);

  return (
    <section className="space-y-6">
      {/* 결과 글은 화면 위쪽에 붙여, 아래쪽 카드에서 승인을 눌러도 바로 보이게 한다. */}
      <div className="sticky top-0 z-20 bg-white">
        <ResultBox text={result} />
      </div>

      <div className="space-y-2 rounded border p-4">
        <h2 className="text-lg font-semibold">대회 자료</h2>
        {started ? (
          <pre className="whitespace-pre-wrap rounded bg-gray-50 p-2 text-sm">{source || '(자료 없음)'}</pre>
        ) : (
          <>
            <textarea
              ref={sourceRef}
              data-testid="source-text"
              defaultValue={source}
              rows={6}
              maxLength={20000}
              className="w-full border p-2"
              placeholder="문항의 근거가 될 글을 붙여 넣으세요."
            />
            <div className="flex gap-2">
              <button
                data-testid="source-save"
                type="button"
                disabled={pending}
                onClick={() => run(() => saveSource(contestId, sourceRef.current?.value ?? ''))}
                className="rounded border px-3 py-1"
              >
                자료 저장
              </button>
              {aiDraft && (
                <button
                  data-testid="ai-draft"
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    run(async () => {
                      const saved = await saveSource(contestId, sourceRef.current?.value ?? '');
                      return saved.ok ? aiDraft(contestId) : saved;
                    })
                  }
                  className="rounded border px-3 py-1"
                >
                  AI로 초안 만들기
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {!started && (
        <form
          key={formKey}
          onSubmit={(e) => {
            // <form action>은 제출 뒤 입력 칸을 비우므로, 막혔을 때 입력값을 지키려고 onSubmit을 쓴다.
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            run(() => saveQuestion(contestId, editing?.id ?? null, fd), () => {
              setEditing(null);
              setFormKey((k) => k + 1);
            });
          }}
          className="space-y-2 rounded border p-4"
        >
          <h2 className="text-lg font-semibold">{editing ? '초안 고치기' : '문항 넣기(4지선다)'}</h2>
          <p className="text-sm text-gray-600">
            저장하면 초안이 됩니다. 승인한 문항만 대회에 쓰이며, 승인 문항이 5~20개여야 응시할 수 있습니다.
          </p>
          <label className="block">
            본문
            <textarea data-testid="question-body" name="body" defaultValue={editing?.body} required rows={2} className="w-full border p-2" />
          </label>
          {[1, 2, 3, 4].map((n) => (
            <label key={n} className="block">
              선택지 {n}
              <input
                data-testid={`question-choice-${n}`}
                name={`choice_${n}`}
                defaultValue={editing?.choices[n - 1]}
                required
                className="ml-2 w-80 border px-2 py-1"
              />
            </label>
          ))}
          <label className="block">
            정답 번호(1~4)
            <input
              data-testid="question-correct"
              name="correct_choice"
              type="number"
              min={1}
              max={4}
              defaultValue={editing?.correct_choice}
              required
              className="ml-2 w-20 border px-2 py-1"
            />
          </label>
          <label className="block">
            판단 기준(가장, 최초, 최고, 제일, 최대, 최소가 있으면 무엇으로 잰 것인지, 언제 기준인지)
            <input data-testid="question-criterion" name="criterion" defaultValue={editing?.criterion} className="w-full border px-2 py-1" />
          </label>
          <label className="block">
            근거 문장(대회 자료에서 그대로 따온 문장)
            <textarea data-testid="question-evidence" name="evidence" defaultValue={editing?.evidence} rows={2} className="w-full border p-2" />
          </label>
          <label className="block">
            근거의 출처(자료를 어디서 가져왔는지)
            <input
              data-testid="question-evidence-source"
              name="evidence_source"
              defaultValue={editing?.evidence_source}
              className="w-full border px-2 py-1"
            />
          </label>
          <div className="flex gap-2">
            <button data-testid="question-save" type="submit" disabled={pending} className="rounded bg-black px-3 py-1 text-white">
              {editing ? '고친 초안 저장' : '초안 저장'}
            </button>
            {editing && (
              <button type="button" onClick={() => { setEditing(null); setFormKey((k) => k + 1); }} className="rounded border px-3 py-1">
                고치기 취소
              </button>
            )}
          </div>
        </form>
      )}

      <div className="space-y-2">
        <h2 className="text-lg font-semibold">초안 {drafts.length}개</h2>
        <ul className="space-y-2">
          {drafts.map((q) => (
            <li key={q.id} data-card className="space-y-1 rounded border p-3">
              <QuestionDetail q={q} />
              {!started && (
                <div className="flex gap-2">
                  <button
                    data-testid="question-approve"
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => approveQuestion(contestId, q.id))}
                    className="rounded bg-black px-3 py-1 text-white"
                  >
                    승인
                  </button>
                  <button type="button" onClick={() => { setEditing(q); setFormKey((k) => k + 1); }} className="rounded border px-3 py-1">
                    고치기
                  </button>
                  <button type="button" disabled={pending} onClick={() => run(() => deleteQuestion(contestId, q.id))} className="rounded border px-3 py-1">
                    지우기
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <h2 className="text-lg font-semibold">승인한 문항 {approved.length}개</h2>
        <ul className="space-y-2">
          {approved.map((q) => (
            <li key={q.id} data-card className="space-y-1 rounded border border-green-500 p-3">
              <QuestionDetail q={q} />
              {!started && (
                <button
                  data-testid="question-unapprove"
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => unapproveQuestion(contestId, q.id))}
                  className="rounded border px-3 py-1"
                >
                  승인 취소
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function QuestionDetail({ q }: { q: SetterQuestion }) {
  return (
    <>
      <p className="font-medium">{q.body}</p>
      <ol className="list-decimal pl-6 text-sm">
        {q.choices.map((c, i) => (
          <li key={i} className={i + 1 === q.correct_choice ? 'font-semibold' : ''}>
            {c}
            {i + 1 === q.correct_choice && ' (정답)'}
          </li>
        ))}
      </ol>
      <p className="text-sm text-gray-600">판단 기준: {q.criterion || '(없음)'}</p>
      <p className="text-sm text-gray-600">근거: {q.evidence || '(없음)'}</p>
      <p className="text-sm text-gray-600">출처: {q.evidence_source || '(없음)'}</p>
    </>
  );
}
