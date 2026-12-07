import { redirect } from 'next/navigation';
import AuthBox from '@/components/AuthBox';
import { getSessionProfile } from '@/lib/supabase/server';

export default async function Home() {
  const session = await getSessionProfile();
  if (session && !session.profile) redirect('/onboarding');
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">퀴즈 대회</h1>
      <AuthBox loggedIn={!!session} profile={session?.profile ?? null} />
    </div>
  );
}
