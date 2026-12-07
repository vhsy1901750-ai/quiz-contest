// 2026-12-07 22:36 KST
// 로그인 상태면 이름, 역할, 로그아웃 단추를, 아니면 로그인 칸을 보인다.
import { logoutAction } from '@/app/actions/auth';
import LoginForm from '@/components/LoginForm';
import type { Profile } from '@/lib/supabase/server';

export default function AuthBox({ profile, loggedIn }: { profile: Profile | null; loggedIn: boolean }) {
  if (!loggedIn) return <LoginForm />;
  return (
    <section className="flex items-center gap-3 rounded border p-3">
      <span>
        {profile ? `${profile.display_name}(${profile.role === 'setter' ? '출제자' : '응시자'})` : '역할을 고르지 않음'}
      </span>
      <form action={logoutAction}>
        <button data-testid="logout" type="submit" className="rounded border px-3 py-1">
          로그아웃
        </button>
      </form>
    </section>
  );
}
