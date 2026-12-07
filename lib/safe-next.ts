// 2026-12-07 03:27 KST
// 로그인 뒤 돌아갈 주소: 같은 사이트 안의 경로만 허용한다(열린 리디렉션 방지).
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}
