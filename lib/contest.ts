// 2026-12-07 22:48 KST
export type Contest = { id: string; setter_id: string; title: string; starts_at: string; ends_at: string };

/** 화면 표시용 상태. 실제 허용 여부는 DB 함수가 now()로 판단한다. */
export function contestState(c: Pick<Contest, 'starts_at' | 'ends_at'>, now = Date.now()): '시작 전' | '진행 중' | '끝남' {
  if (now < new Date(c.starts_at).getTime()) return '시작 전';
  if (now < new Date(c.ends_at).getTime()) return '진행 중';
  return '끝남';
}

export const revealAt = (c: Pick<Contest, 'ends_at'>) => new Date(new Date(c.ends_at).getTime() + 5 * 60_000);
