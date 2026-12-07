// 2026-12-07 22:36 KST
import { redirect } from 'next/navigation';
import AuthBox from '@/components/AuthBox';
import { getSessionProfile } from '@/lib/supabase/server';

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const session = await getSessionProfile();
  if (session && !session.profile) redirect('/onboarding');
  const { error } = await searchParams;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">로그인</h1>
      {error === 'github' && <p className="text-red-600">깃허브 로그인을 마치지 못했습니다. 다시 시도해 주세요.</p>}
      <AuthBox loggedIn={!!session} profile={session?.profile ?? null} />
    </div>
  );
}
