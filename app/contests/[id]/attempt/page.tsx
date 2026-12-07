// 2026-12-07 23:01 KST
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import AttemptForm, { type AttemptView } from '@/components/player/AttemptForm';
import { createClient, getSessionProfile } from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function AttemptPage({ params }: PageProps<'/contests/[id]/attempt'>) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const session = await getSessionProfile();
  if (!session) redirect('/login');
  const supabase = await createClient();
  // 자기 응시만 RLS로 읽힌다. 응시가 없으면 대회 화면으로(새 응시는 거기서 시작).
  const { data: attempt } = await supabase
    .from('qz_attempts')
    .select('id')
    .eq('contest_id', id)
    .eq('player_id', session.userId)
    .maybeSingle();
  if (!attempt) redirect(`/contests/${id}`);
  const { data: view, error } = await supabase.rpc('qz_attempt_view', { p_attempt_id: attempt.id });
  if (error || !view) redirect(`/contests/${id}`);
  const v = view as AttemptView;
  return (
    <div className="space-y-4">
      <Link href={`/contests/${id}`} className="underline">
        ← 대회 화면
      </Link>
      <h1 className="text-2xl font-bold">{v.contest_title} 응시</h1>
      <AttemptForm view={v} />
    </div>
  );
}
