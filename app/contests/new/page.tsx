// 2026-12-07 22:48 KST
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionProfile } from '@/lib/supabase/server';
import ContestForm from './ContestForm';

export default async function NewContestPage() {
  const session = await getSessionProfile();
  if (!session) redirect('/login');
  if (!session.profile) redirect('/onboarding');
  return (
    <div className="space-y-4">
      <Link href="/" className="underline">
        ← 대회 목록
      </Link>
      <h1 className="text-2xl font-bold">대회 열기</h1>
      {session.profile.role === 'setter' ? <ContestForm /> : <p>출제자만 대회를 열 수 있습니다.</p>}
    </div>
  );
}
