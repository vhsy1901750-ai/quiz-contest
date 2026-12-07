// 2026-12-07 22:48 KST
// 결과 안내(data-testid="result"). 화면마다 1개만 둔다. 첫 낱말: 제출, 지각, 막힘, 실패.
export default function ResultBox({ text }: { text: string }) {
  if (!text) return null;
  const bad = /^(막힘|실패|지각)/.test(text);
  return (
    <p data-testid="result" role="status" className={`rounded border p-2 ${bad ? 'border-red-400 text-red-700' : 'border-green-500 text-green-700'}`}>
      {text}
    </p>
  );
}
