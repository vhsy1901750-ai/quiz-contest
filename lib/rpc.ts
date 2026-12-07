// 2026-12-07 03:27 KST
// DB 함수 오류를 result 글로 바꾼다. 「막힘: …」은 그대로 보이고, 그 밖의 내부 오류 문구는 숨긴다.
export function resultFromError(err: { message?: string } | null | undefined): string {
  const msg = err?.message ?? '';
  return msg.startsWith('막힘') ? msg : '막힘: 요청을 처리하지 못했습니다.';
}
