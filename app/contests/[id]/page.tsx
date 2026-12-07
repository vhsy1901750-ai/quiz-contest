// 2026-12-07 22:48 KST
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Leaderboard, { type LeaderRow } from '@/components/Leaderboard';
import AttemptList, { type SetterAttempt } from '@/components/setter/AttemptList';
import SetterPanel, { type SetterQuestion } from '@/components/setter/SetterPanel';
import { contestState, revealAt, type Contest } from '@/lib/contest';
import { createClient, getSessionProfile } from '@/lib/supabase/server';
import { formatKst } from '@/lib/time';
import { aiDraft } from './actions';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function ContestPage({ params }: PageProps<'/contests/[id]'>) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from('qz_contests').select('id, setter_id, title, starts_at, ends_at').eq('id', id).maybeSingle();
  if (!data) notFound();
  const c = data as Contest;
  const session = await getSessionProfile();
  const isOwner = session?.profile?.role === 'setter' && c.setter_id === session.userId;
  const state = contestState(c);

  const { data: board } = await supabase.rpc('qz_leaderboard', { p_contest_id: id });

  let owner: { questions: SetterQuestion[]; source: string; attempts: SetterAttempt[] } | null = null;
  if (isOwner) {
    const [q, s, a] = await Promise.all([
      supabase.rpc('qz_setter_questions', { p_contest_id: id }),
      supabase.rpc('qz_get_source', { p_contest_id: id }),
      supabase.rpc('qz_setter_attempts', { p_contest_id: id }),
    ]);
    owner = { questions: (q.data ?? []) as SetterQuestion[], source: (s.data as string) ?? '', attempts: (a.data ?? []) as SetterAttempt[] };
  }

  return (
    <div className="space-y-6">
      <Link href="/" className="underline">
        ← 대회 목록
      </Link>
      <h1 className="text-2xl font-bold">{c.title}</h1>
      <dl className="grid grid-cols-[8rem_1fr] gap-1 text-sm">
        <dt>상태</dt>
        <dd>{state}</dd>
        <dt>시작 시각</dt>
        <dd>{formatKst(c.starts_at)}</dd>
        <dt>종료 시각</dt>
        <dd>{formatKst(c.ends_at)}</dd>
        <dt>정답 공개</dt>
        <dd>{formatKst(revealAt(c))}</dd>
      </dl>

      {owner && (
        <>
          <SetterPanel contestId={id} started={state !== '시작 전'} source={owner.source} questions={owner.questions} aiDraft={aiDraft} />
          <AttemptList rows={owner.attempts} />
        </>
      )}

      <Leaderboard rows={((board ?? []) as LeaderRow[]).map((r) => ({ ...r, rank: Number(r.rank) }))} />
    </div>
  );
}
