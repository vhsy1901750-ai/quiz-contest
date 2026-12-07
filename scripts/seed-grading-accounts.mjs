// 2026-12-07 23:06 KST
// 채점용 계정 5개(출제자 2, 응시자 3)를 만들거나 맞춘다(공고 4.2절 1번).
// 사용법: scripts/grading-accounts.example.json을 scripts/grading-accounts.json으로 복사하고
//         e-class 쪽지의 비밀번호를 넣은 뒤 `node scripts/seed-grading-accounts.mjs`를 실행한다.
// grading-accounts.json은 .gitignore에 있어 커밋되지 않는다. secret 키는 .env.local에서 읽는다.
import { readFileSync } from 'node:fs';
import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';

config({ path: '.env.local', quiet: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) throw new Error('.env.local에 NEXT_PUBLIC_SUPABASE_URL과 SUPABASE_SECRET_KEY가 있어야 합니다.');

const accounts = JSON.parse(readFileSync(new URL('./grading-accounts.json', import.meta.url), 'utf8'));
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

async function findUserId(email) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (hit) return hit.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

for (const a of accounts) {
  if (!a.email || !a.password || a.password.startsWith('여기에') || !a.display_name || !['setter', 'player'].includes(a.role)) {
    throw new Error(`계정 정보가 비었거나 잘못되었습니다: ${a.email}`);
  }
  let id = await findUserId(a.email);
  if (id) {
    const { error } = await admin.auth.admin.updateUserById(id, { password: a.password, email_confirm: true });
    if (error) throw error;
  } else {
    const { data, error } = await admin.auth.admin.createUser({ email: a.email, password: a.password, email_confirm: true });
    if (error) throw error;
    id = data.user.id;
  }
  const { error: pe } = await admin
    .from('qz_profiles')
    .upsert({ user_id: id, display_name: a.display_name, role: a.role }, { onConflict: 'user_id' });
  if (pe) throw pe;
  console.log(`준비됨: ${a.email} (${a.role}, ${a.display_name})`);
}
