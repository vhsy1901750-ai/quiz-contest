// 2026-12-07 22:55 KST
// 출제자(감독자)가 보는 응시 목록. 응시마다 화면을 벗어난 횟수(leave-count)를 보인다.
import { formatKst } from '@/lib/time';

export type SetterAttempt = {
  attempt_id: string;
  display_name: string;
  started_at: string;
  submitted_at: string | null;
  is_late: boolean | null;
  score: number | null;
  leave_count: number;
};

export default function AttemptList({ rows }: { rows: SetterAttempt[] }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">응시 목록</h2>
      {rows.length === 0 ? (
        <p className="text-sm">아직 응시한 사람이 없습니다.</p>
      ) : (
        <table className="w-full border text-sm">
          <thead>
            <tr className="bg-gray-50">
              <th className="p-1">이름</th>
              <th className="p-1">시작</th>
              <th className="p-1">상태</th>
              <th className="p-1">점수</th>
              <th className="p-1">화면 이탈</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.attempt_id} className="border-t">
                <td className="p-1">{r.display_name}</td>
                <td className="p-1">{formatKst(r.started_at)}</td>
                <td className="p-1">{r.submitted_at ? (r.is_late ? '지각 제출' : '제출') : '푸는 중 또는 미제출'}</td>
                <td className="p-1">{r.score ?? '-'}</td>
                <td className="p-1" data-testid="leave-count">
                  {r.leave_count}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
