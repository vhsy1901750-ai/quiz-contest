// 2026-12-07 22:55 KST
// 순위표: 제한 시간 안에 낸 응시만. 순위, 이름, 점수, 풀이 시간(초). rank, score, elapsed 칸에는 숫자만 쓴다.
export type LeaderRow = { rank: number; display_name: string; score: number; elapsed: number };

export default function Leaderboard({ rows }: { rows: LeaderRow[] }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">순위표</h2>
      {rows.length === 0 ? (
        <p className="text-sm">아직 제한 시간 안에 낸 답안이 없습니다.</p>
      ) : (
        <table className="w-full border text-sm">
          <thead>
            <tr className="bg-gray-50">
              <th className="p-1">순위</th>
              <th className="p-1">이름</th>
              <th className="p-1">점수(맞힌 문항 수)</th>
              <th className="p-1">풀이 시간(초)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} data-testid="leaderboard-row" className="border-t text-center">
                <td data-testid="rank">{r.rank}</td>
                <td data-testid="name">{r.display_name}</td>
                <td data-testid="score">{r.score}</td>
                <td data-testid="elapsed">{r.elapsed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
