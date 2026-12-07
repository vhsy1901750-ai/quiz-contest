// 2026-12-07 22:55 KST
'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { resultFromError } from '@/lib/rpc';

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

export async function deleteQuestion(contestId: string, questionId: string): Promise<ActionResult> {
  if (!UUID.test(contestId) || !UUID.test(questionId)) return bad();
  return call(contestId, 'qz_delete_question', { p_question_id: questionId }, '삭제: 문항을 지웠습니다.');
}
