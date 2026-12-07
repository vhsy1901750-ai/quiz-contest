// 2026-12-07 22:48 KST
'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { resultFromError } from '@/lib/rpc';
import { parseKstInput } from '@/lib/time';

export type ResultState = { result: string };

export async function createContestAction(_prev: ResultState, formData: FormData): Promise<ResultState> {
  const title = String(formData.get('title') ?? '');
  const starts = parseKstInput(String(formData.get('starts_at') ?? ''));
  const ends = parseKstInput(String(formData.get('ends_at') ?? ''));
  const source = String(formData.get('source_text') ?? '');
  if (!starts || !ends) return { result: '막힘: 시작 시각과 종료 시각을 올바른 형식으로 넣어 주세요.' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_create_contest', {
    p_title: title,
    p_starts_at: starts.toISOString(),
    p_ends_at: ends.toISOString(),
    p_source_text: source,
  });
  if (error) return { result: resultFromError(error) };
  redirect(`/contests/${data as string}`);
}
