// 2026-12-07 22:53 KST
// 오픈라우터로 문항 초안을 만든다. 서버에서만 쓴다(키는 OPENROUTER_API_KEY, 브라우저로 보내지 않음).
// 실패는 모두 throw하고, 부르는 쪽이 「실패」를 보이고 손으로 넣는 칸을 안내한다.
import 'server-only';

export type Draft = {
  body: string;
  choices: [string, string, string, string];
  correct_choice: 1 | 2 | 3 | 4;
  criterion: string;
  evidence: string;
};

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

export function parseDrafts(raw: string): Draft[] {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  const items = Array.isArray(data) ? data : (data as { questions?: unknown })?.questions;
  if (!Array.isArray(items)) return [];
  const out: Draft[] = [];
  for (const it of items) {
    const q = it as Record<string, unknown>;
    const choices = q.choices;
    const correct = q.correct_choice;
    if (!isText(q.body) || !Array.isArray(choices) || choices.length !== 4 || !choices.every(isText)) continue;
    if (typeof correct !== 'number' || ![1, 2, 3, 4].includes(correct)) continue;
    out.push({
      body: q.body,
      choices: choices as Draft['choices'],
      correct_choice: correct as Draft['correct_choice'],
      criterion: typeof q.criterion === 'string' ? q.criterion : '',
      evidence: typeof q.evidence === 'string' ? q.evidence : '',
    });
    if (out.length === 10) break;
  }
  return out;
}

/** 실패 원인을 화면용 짧은 글로 바꾼다. 키 값이나 응답 본문은 담지 않는다. */
export function aiFailureReason(err: unknown): string {
  const msg = err instanceof Error ? err.message : '';
  if (msg === 'OPENROUTER_API_KEY 없음') return '키 설정 없음';
  if (msg === '쓸 수 있는 초안 없음') return 'AI 응답에 쓸 수 있는 초안 없음';
  const http = /^오픈라우터 HTTP (\d{3})$/.exec(msg);
  if (http) {
    const s = Number(http[1]);
    if (s === 401 || s === 403) return `키가 올바르지 않음(${s})`;
    if (s === 402) return '잔액 부족(402)';
    if (s === 429) return '요청 한도 초과(429)';
    return `AI 서비스 오류(${s})`;
  }
  return '시간 초과 또는 연결 오류';
}

const SYSTEM = [
  '너는 퀴즈 출제 도우미다. 사용자가 준 자료만 근거로 한국어 4지선다 문항을 3~5개 만든다.',
  '반드시 JSON 하나만 출력한다: {"questions":[{"body":"...","choices":["","","",""],"correct_choice":1,"criterion":"","evidence":"..."}]}',
  'evidence에는 자료에서 한 글자도 바꾸지 않고 그대로 복사한 문장을 넣는다.',
  '본문이나 선택지에 가장, 최초, 최고, 제일, 최대, 최소가 있으면 criterion에 무엇으로 잰 것인지, 언제 기준인지 적는다. 없으면 빈 글로 둔다.',
  '선택지 4개는 서로 달라야 한다. correct_choice는 정답 선택지의 번호(1~4)다.',
].join('\n');

export async function generateDrafts(
  sourceText: string,
  opts: { apiKey?: string; model?: string; fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<Draft[]> {
  const apiKey = opts.apiKey ?? process.env.OPENROUTER_API_KEY ?? '';
  const model = opts.model ?? process.env.OPENROUTER_MODEL ?? 'openai/gpt-4o-mini';
  if (!apiKey) throw new Error('OPENROUTER_API_KEY 없음');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 20_000);
  try {
    const res = await (opts.fetchImpl ?? fetch)('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `자료:\n${sourceText}` },
        ],
        temperature: 0.3,
        max_tokens: 3000,
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`오픈라우터 HTTP ${res.status}`);
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const drafts = parseDrafts(json.choices?.[0]?.message?.content ?? '');
    if (drafts.length === 0) throw new Error('쓸 수 있는 초안 없음');
    return drafts;
  } finally {
    clearTimeout(timer);
  }
}
