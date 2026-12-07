// 2026-12-07 22:36 KST
// 서버용 Supabase 클라이언트: publishable 키 + 쿠키의 사용자 세션. secret 키는 쓰지 않는다.
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // 서버 컴포넌트에서는 쿠키를 쓸 수 없다. proxy.ts가 세션을 갱신한다.
        }
      },
    },
  });
}

export type Profile = { user_id: string; display_name: string; role: 'setter' | 'player' };

/** 로그인하지 않았으면 null. 로그인했지만 역할을 안 골랐으면 profile이 null. */
export async function getSessionProfile(): Promise<{ userId: string; profile: Profile | null } | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: profile } = await supabase
    .from('qz_profiles')
    .select('user_id, display_name, role')
    .eq('user_id', userId)
    .maybeSingle();
  return { userId, profile: (profile as Profile | null) ?? null };
}
