// 2026-12-07 22:55 KST
'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { resultFromError } from '@/lib/rpc';
import { aiFailureReason, generateDrafts } from '@/lib/ai';

export type ActionResult = { result: string; ok: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const bad = (): ActionResult => ({ result: '막힘: 잘못된 요청입니다.', ok: false });
const str = (fd: FormData, k: string) => String(fd.get(k) ?? '');

async function call(contestId: string, fn: string, args: Record<string, unknown>, okText: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) return { result: resultFromError(error), ok: false };
  revalidatePath(`/contests/${contestId}`);
  return { result: okText, ok: true };
}

export async function saveSource(contestId: string, source: string): Promise<ActionResult> {
  if (!UUID.test(contestId) || typeof source !== 'string') return bad();
  return call(contestId, 'qz_save_source', { p_contest_id: contestId, p_source_text: source }, '저장: 자료를 저장했습니다.');
}

export async function saveQuestion(contestId: string, questionId: string | null, fd: FormData): Promise<ActionResult> {
  if (!UUID.test(contestId) || (questionId !== null && !UUID.test(questionId))) return bad();
  const correct = Number(str(fd, 'correct_choice').trim());
  const fields = {
    p_body: str(fd, 'body'),
    p_choices: [1, 2, 3, 4].map((n) => str(fd, `choice_${n}`)),
    p_correct_choice: Number.isInteger(correct) ? correct : 0,
    p_criterion: str(fd, 'criterion'),
    p_evidence: str(fd, 'evidence'),
    p_evidence_source: str(fd, 'evidence_source'),
  };
  // 자료 칸이 문항 양식과 함께 있으면 먼저 저장한다(공고 2.6.10: source-save가 없으면 문항을 저장할 때 함께 저장).
  if (fd.has('source_text')) {
    const r = await saveSource(contestId, str(fd, 'source_text'));
    if (!r.ok) return r;
  }
  return questionId
    ? call(contestId, 'qz_update_question', { p_question_id: questionId, ...fields }, '저장: 초안을 고쳤습니다.')
    : call(contestId, 'qz_add_question', { p_contest_id: contestId, ...fields }, '저장: 초안으로 저장했습니다. 승인해야 대회에 쓰입니다.');
}

export async function approveQuestion(contestId: string, questionId: string): Promise<ActionResult> {
  if (!UUID.test(contestId) || !UUID.test(questionId)) return bad();
  return call(contestId, 'qz_approve_question', { p_question_id: questionId }, '승인: 문항을 승인했습니다.');
}

export async function unapproveQuestion(contestId: string, questionId: string): Promise<ActionResult> {
  if (!UUID.test(contestId) || !UUID.test(questionId)) return bad();
  return call(contestId, 'qz_unapprove_question', { p_question_id: questionId }, '취소: 승인을 취소했습니다.');
}

const AI_FAIL = '실패: AI 초안을 만들지 못했습니다. 아래 「문항 넣기」 칸에 문항을 직접 넣어 주세요.';

/** 대회 자료로 AI 초안을 만든다. 초안은 승인 전이며, 근거의 출처는 출제자가 채운다. */
export async function aiDraft(contestId: string): Promise<ActionResult> {
  if (!UUID.test(contestId)) return bad();
  const supabase = await createClient();
  const { data: source, error } = await supabase.rpc('qz_get_source', { p_contest_id: contestId });
  if (error) return { result: resultFromError(error), ok: false };
  const { data: c } = await supabase.from('qz_contests').select('starts_at').eq('id', contestId).single();
  if (!c || Date.now() >= new Date(c.starts_at).getTime()) {
    return { result: '막힘: 시작한 대회에는 초안을 만들 수 없습니다.', ok: false };
  }
  const text = String(source ?? '');
  if (!text.trim() || text.length > 20000) return { result: `${AI_FAIL} (자료가 비었거나 너무 깁니다.)`, ok: false };
  let drafts;
  try {
    drafts = await generateDrafts(text);
  } catch (e) {
    const reason = aiFailureReason(e);
    console.error(`AI 초안 실패: ${reason}`);
    return { result: `${AI_FAIL} (원인: ${reason})`, ok: false };
  }
  let saved = 0;
  for (const d of drafts) {
    const { error: e } = await supabase.rpc('qz_add_question', {
      p_contest_id: contestId,
      p_body: d.body,
      p_choices: d.choices,
      p_correct_choice: d.correct_choice,
      p_criterion: d.criterion,
      p_evidence: d.evidence,
      p_evidence_source: '',
    });
    if (!e) saved += 1;
  }
  if (saved === 0) return { result: AI_FAIL, ok: false };
  revalidatePath(`/contests/${contestId}`);
  return { result: `완료: AI 초안 ${saved}개를 만들었습니다. 근거의 출처를 채우고 내용을 확인한 뒤 승인해 주세요.`, ok: true };
}

export async function deleteQuestion(contestId: string, questionId: string): Promise<ActionResult> {
  if (!UUID.test(contestId) || !UUID.test(questionId)) return bad();
  return call(contestId, 'qz_delete_question', { p_question_id: questionId }, '삭제: 문항을 지웠습니다.');
}

/** 새 응시를 시작하고 응시 화면으로 보낸다. 막히면 result에 「막힘」. */
export async function startAttempt(contestId: string): Promise<ActionResult> {
  if (!UUID.test(contestId)) return bad();
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_start_attempt', { p_contest_id: contestId });
  if (error) return { result: resultFromError(error), ok: false };
  redirect(`/contests/${contestId}/attempt`);
}

/** 응시 화면을 벗어난 횟수를 1 늘린다. 실패하면 null. */
export async function recordLeave(attemptId: string): Promise<number | null> {
  if (!UUID.test(attemptId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_record_leave', { p_attempt_id: attemptId });
  return error ? null : (data as number);
}

/** 답안 제출. answers: {문항 id: 섞기 전 선택지 번호 1~4}. */
export async function submitAttempt(contestId: string, attemptId: string, answers: Record<string, number>): Promise<ActionResult> {
  if (!UUID.test(contestId) || !UUID.test(attemptId) || typeof answers !== 'object' || answers === null) return bad();
  const clean: Record<string, number> = {};
  for (const [k, v] of Object.entries(answers)) {
    if (!UUID.test(k) || !Number.isInteger(v) || v < 1 || v > 4) return bad();
    clean[k] = v;
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_submit_attempt', { p_attempt_id: attemptId, p_answers: clean });
  if (error) return { result: resultFromError(error), ok: false };
  revalidatePath(`/contests/${contestId}`);
  const row = (data as { score: number; is_late: boolean }[])[0];
  return row.is_late
    ? { result: '지각: 제한 시간(5분)이 지나 낸 답안이라 0점으로 기록했습니다. 순위표에는 오르지 않습니다.', ok: true }
    : { result: `제출: 답안을 냈습니다. 점수는 ${row.score}점입니다.`, ok: true };
}
