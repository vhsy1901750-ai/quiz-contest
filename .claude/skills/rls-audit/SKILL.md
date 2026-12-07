---
name: rls-audit
description: Supabase MCP로 qz_ 테이블의 RLS, 정책, 테이블 권한, 함수 실행 권한을 나열하고 docs/DESIGN.md 3.3 표와 비교한다. DB를 바꾼 뒤, 마감 전, 보고서용 확인 화면이 필요할 때 쓴다.
---
<!-- 2026-12-07 23:06 KST -->

# RLS와 권한 점검

Supabase 프로젝트 `cwfbxvugmnywyyuggthk`의 접근 설정이 설계와 같은지 확인한다. 바꾸지 않고 읽기만 한다.

## 순서

1. Supabase MCP `execute_sql`로 아래를 차례로 실행하고, 결과를 그대로 보인다.

```sql
-- RLS 켜짐 여부
select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace and relname like 'qz\_%' and relkind = 'r' order by 1;

-- 정책
select tablename, policyname, cmd, roles, qual from pg_policies where tablename like 'qz\_%' order by 1, 2;

-- 테이블 권한(anon, authenticated)
select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and table_name like 'qz\_%' and grantee in ('anon', 'authenticated')
group by 1, 2 order by 1, 2;

-- 함수 실행 권한과 security definer, search_path
select p.proname, p.prosecdef,
       has_function_privilege('anon', p.oid, 'execute') as anon_exec,
       has_function_privilege('authenticated', p.oid, 'execute') as auth_exec,
       p.proconfig
from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'qz\_%' order by 1;
```

2. `docs/DESIGN.md` 3.3 표와 비교한다.
   - qz_contests만 anon, authenticated 모두 SELECT
   - qz_profiles, qz_attempts, qz_responses는 authenticated SELECT만, 정책은 자기 행
   - qz_questions, qz_contest_sources는 권한 없음, 정책 없음
   - 모든 함수 `prosecdef = true`, `proconfig`에 `search_path=""`
   - anon 실행은 `qz_leaderboard`만, `qz__`로 시작하는 내부 도우미는 아무도 실행 못 함
3. Supabase MCP `get_advisors`(security)를 실행해 새 경고가 있는지 본다. 함수 실행 경고는 설계상 의도한 것임을 구분해 적는다.
4. 표와 다른 곳을 목록으로 보고한다. 다른 곳이 없으면 「설계와 같음」과 근거가 된 쿼리 결과를 보인다.

## 주의

- 결과를 요약만 하지 말고 쿼리 결과 원문을 함께 보인다(보고서 증거용).
- 접근 설정을 바꾸는 일은 이 스킬이 하지 않는다. 바꿀 때는 `supabase/migrations/`에 새 파일을 만들고 사람의 확인을 받는다.
