// 2026-12-07 22:36 KST
// 브라우저용 클라이언트: 깃허브 로그인 시작에만 쓴다(데이터는 서버가 읽는다).
import { createBrowserClient } from '@supabase/ssr';

export function createClient() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}
