// 2026-12-07 23:01 KST
// 내 답안과 점수. 정답 공개 시각 전에는 행 안에 정답이나 맞고 틀림에 관한 글을 두지 않는다(공고 2.6.7).
import { formatKst } from '@/lib/time';

export type MyResult = {
  submitted_at: string | null;
  is_late: boolean | null;
  score: number | null;
  elapsed: number | null;
  revealed: boolean;
  reveal_at: string;
  rows: { question_id: string; body: string; my_choice_text: string | null; correct_choice_text: string | null }[];
};

export default function MyAnswers({ r }: { r: MyResult }) {
  return (
    <section data-testid="my-answers" className="space-y-2 rounded border p-4">
      <h2 className="text-lg font-semibold">내 답안</h2>
      <p>
        점수: <span data-testid="my-score">{r.score ?? 0}</span>
        {r.is_late && ' (지각 제출이라 0점입니다)'}
        {r.elapsed !== null && ` | 풀이 시간 ${r.elapsed}초`}
      </p>
      {!r.revealed && <p className="text-sm text-gray-600">문항별 결과는 {formatKst(r.reveal_at)}에 공개됩니다.</p>}
      <ol className="list-decimal space-y-1 pl-6">
        {r.rows.map((row) => (
          <li key={row.question_id} data-testid="my-answer-row">
            <span>{row.body}</span>
            <span className="ml-2 text-sm">
              내 선택: <span data-testid="my-choice">{row.my_choice_text ?? '(고르지 않음)'}</span>
            </span>
            {r.revealed && row.correct_choice_text !== null && (
              <span className="ml-2 text-sm">
                정답: <span data-testid="correct-choice">{row.correct_choice_text}</span>
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
