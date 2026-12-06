// 2026-12-07 02:41 KST
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });

for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY']) {
  if (!process.env[name]) throw new Error(`.env.local에 ${name}이 없습니다.`);
}
