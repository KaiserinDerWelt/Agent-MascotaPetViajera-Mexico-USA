-- Lock down writes to public.documents (2026-12-16).
-- Run once in Supabase Dashboard -> SQL Editor on the live project. Safe to re-run.
-- After this, the public anon key can only SELECT documents and call match_documents.
-- Writes need the service role key: api/documents.ts on Vercel, or the scripts with
-- SUPABASE_SERVICE_ROLE_KEY in .env. Deploy the app change before or together with this.

begin;

drop policy if exists "documents_insert_anon" on public.documents;
drop policy if exists "documents_delete_anon" on public.documents;

revoke insert, update, delete, truncate on table public.documents from anon, authenticated;
grant select on table public.documents to anon, authenticated;

commit;

-- Check (should list only documents_select_anon):
-- select policyname, cmd, roles from pg_policies where schemaname = 'public' and tablename = 'documents';
-- Check (anon should have only SELECT):
-- select grantee, privilege_type from information_schema.role_table_grants
--   where table_schema = 'public' and table_name = 'documents' and grantee in ('anon', 'authenticated');
