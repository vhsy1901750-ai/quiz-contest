// 2026-12-07 03:27 KST
// 시각 칸 입력 해석과 한국 시각 표시. Vercel 서버는 UTC이므로 new Date('YYYY-MM-DDTHH:mm')를 쓰지 않는다.

const INPUT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:\d{2})?$/;

/** 오프셋이 없으면 한국 시각(+09:00)으로, 있으면 그 오프셋대로 해석한다. 형식이 틀리면 null. */
export function parseKstInput(input: string): Date | null {
  const m = INPUT.exec(input.trim());
  if (!m) return null;
  const [, ys, mos, ds, hs, mis, ss, tz] = m;
  const [y, mo, d, h, mi, s] = [ys, mos, ds, hs, mis, ss ?? '0'].map(Number);
  if (h > 23 || mi > 59 || s > 59) return null;
  const day = new Date(Date.UTC(y, mo - 1, d));
  if (day.getUTCFullYear() !== y || day.getUTCMonth() !== mo - 1 || day.getUTCDate() !== d) return null;
  let offsetMin = 9 * 60;
  if (tz === 'Z') offsetMin = 0;
  else if (tz) offsetMin = (tz[0] === '-' ? -1 : 1) * (Number(tz.slice(1, 3)) * 60 + Number(tz.slice(4, 6)));
  return new Date(Date.UTC(y, mo - 1, d, h, mi, s) - offsetMin * 60_000);
}

const fmt = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' });

export function formatKst(value: string | Date): string {
  return fmt.format(typeof value === 'string' ? new Date(value) : value);
}
