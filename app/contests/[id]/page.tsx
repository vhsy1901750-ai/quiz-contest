// 2026-12-07 22:48 KST
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { contestState, revealAt, type Contest } from '@/lib/contest';
import { createClient } from '@/lib/supabase/server';
import { formatKst } from '@/lib/time';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function ContestPage({ params }: PageProps<'/contests/[id]'>) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from('qz_contests').select('id, setter_id, title, starts_at, ends_at').eq('id', id).maybeSingle();
  if (!data) notFound();
  const c = data as Contest;
  return (
    <div className="space-y-4">
      <Link href="/" className="underline">
        ← 대회 목록
      </Link>
      <h1 className="text-2xl font-bold">{c.title}</h1>
      <dl className="grid grid-cols-[8rem_1fr] gap-1 text-sm">
        <dt>상태</dt>
        <dd>{contestState(c)}</dd>
        <dt>시작 시각</dt>
        <dd>{formatKst(c.starts_at)}</dd>
        <dt>종료 시각</dt>
        <dd>{formatKst(c.ends_at)}</dd>
        <dt>정답 공개</dt>
        <dd>{formatKst(revealAt(c))}</dd>
      </dl>
    </div>
  );
}
