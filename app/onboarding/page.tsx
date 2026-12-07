// 2026-12-07 22:36 KST
import { redirect } from 'next/navigation';
import { getSessionProfile } from '@/lib/supabase/server';
import OnboardingForm from './OnboardingForm';

export default async function OnboardingPage() {
  const session = await getSessionProfile();
  if (!session) redirect('/login');
  if (session.profile) redirect('/');
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">역할 고르기</h1>
      <p>역할은 한 번 정하면 바꿀 수 없습니다. 출제자는 대회를 열고, 응시자는 대회에 응시합니다.</p>
      <OnboardingForm />
    </div>
  );
}
