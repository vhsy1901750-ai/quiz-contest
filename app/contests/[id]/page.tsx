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
import StartAttempt from '@/components/player/StartAttempt';
import MyAnswers, { type MyResult } from '@/components/player/MyAnswers';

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

  // 응시자: 내 응시 상태에 따라 시작 단추, 이어 풀기, 내 답안 가운데 하나를 보인다.
  let player: { attempt: { id: string; submitted_at: string | null } | null; result: MyResult | null } | null = null;
  if (session?.profile?.role === 'player') {
    const { data: attempt } = await supabase
      .from('qz_attempts')
      .select('id, submitted_at')
      .eq('contest_id', id)
      .eq('player_id', session.userId)
      .maybeSingle();
    let result: MyResult | null = null;
    if (attempt?.submitted_at) {
      const { data: r } = await supabase.rpc('qz_my_result', { p_contest_id: id });
      result = (r as MyResult | null) ?? null;
    }
    player = { attempt: attempt ?? null, result };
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

      {player && (
        <section className="space-y-2">
          {player.attempt === null ? (
            state === '진행 중' ? (
              <StartAttempt contestId={id} />
            ) : (
              <p>{state === '시작 전' ? '아직 시작하지 않은 대회입니다.' : '끝난 대회라 응시할 수 없습니다.'}</p>
            )
          ) : player.attempt.submitted_at === null ? (
            <Link href={`/contests/${id}/attempt`} className="inline-block rounded bg-black px-4 py-2 text-white">
              이어 풀기
            </Link>
          ) : (
            player.result && <MyAnswers r={player.result} />
          )}
        </section>
      )}
      {!session && <p className="text-sm">로그인하면 응시할 수 있습니다. 순위표는 누구나 볼 수 있습니다.</p>}

      <Leaderboard rows={((board ?? []) as LeaderRow[]).map((r) => ({ ...r, rank: Number(r.rank) }))} />
    </div>
  );
}
