import Link from 'next/link';
import { redirect } from 'next/navigation';
import AuthBox from '@/components/AuthBox';
import { contestState, type Contest } from '@/lib/contest';
import { createClient, getSessionProfile } from '@/lib/supabase/server';
import { formatKst } from '@/lib/time';

export default async function Home() {
  const session = await getSessionProfile();
  if (session && !session.profile) redirect('/onboarding');
  const supabase = await createClient();
  // 쪽 나누기나 개수 제한 없이 모든 대회를 보인다(공고 2.6.1, 12/04).
  const { data } = await supabase
    .from('qz_contests')
    .select('id, setter_id, title, starts_at, ends_at')
    .order('starts_at', { ascending: false });
  const contests = (data ?? []) as Contest[];
  const isSetter = session?.profile?.role === 'setter';

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">퀴즈 대회</h1>
      <AuthBox loggedIn={!!session} profile={session?.profile ?? null} />
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">대회 목록</h2>
          {isSetter && (
            <Link data-testid="contest-new" href="/contests/new" className="rounded bg-black px-3 py-1 text-white">
              대회 열기
            </Link>
          )}
        </div>
        {contests.length === 0 && <p>아직 열린 대회가 없습니다.</p>}
        <ul className="divide-y rounded border">
          {contests.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-2">
              <Link data-testid="contest-link" href={`/contests/${c.id}`} className="font-medium underline">
                {c.title}
              </Link>
              <span className="text-sm text-gray-600">
                {contestState(c)} | {formatKst(c.starts_at)} ~ {formatKst(c.ends_at)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
