// 2026-12-07 22:36 KST
'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { resultFromError } from '@/lib/rpc';

export type OnboardingState = { error: string };

export async function chooseRoleAction(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const name = String(formData.get('display_name') ?? '').trim();
  const role = String(formData.get('role') ?? '');
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_create_profile', { p_display_name: name, p_role: role });
  if (error) return { error: resultFromError(error) };
  redirect('/');
}
