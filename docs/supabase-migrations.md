# Supabase migrations for the hybrid search release

The hybrid search code (`lib/chat.ts`) needs two steps from `AgentJustino/supabase/schema.sql`.
Both are additive: the old `match_documents` keeps working, so the code on `main` before this
release is not affected by them.

According to [rag-improvement-plan.md](rag-improvement-plan.md), both steps were applied to the
live project through the SQL editor on 2026-11-12. Check before deploying (section 3).

## 1. Step 6: no duplicate chunks

Adds `content_hash` (generated from `content`) and a unique index on it.

- Run it **after** removing duplicates (`npm run clean-docs -- --yes`, or the generated
  `backups/<file>.cleanup.sql`). Creating the unique index fails while duplicates exist.
- Effect: re-uploading a PDF no longer stores the same chunk twice. `lib/documentsApi.ts`
  (behind `api/documents.ts`) counts chunks that hit the index (error `23505`) as duplicates.

## 2. Step 7: hybrid search

Adds the generated columns `doc_type` and `fts` (Spanish `tsvector`), a GIN index on `fts`, and the
function `match_documents_hybrid(query_text, query_embedding, match_count, include_directory, rrf_k)`,
executable by `anon` and `authenticated`.

- If the function is missing, `lib/chat.ts` falls back to `match_documents` (vector only), so the
  app still answers, with worse retrieval.
- The SQL does not schema-qualify the `vector` type, so it works whether pgvector lives in
  `public` or `extensions`.

## 3. Check the live project

Run in Supabase → SQL Editor. Every row should return `true`:

```sql
select
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'documents' and column_name = 'content_hash') as step6_column,
  exists (select 1 from pg_indexes
          where schemaname = 'public' and indexname = 'documents_content_hash_key') as step6_index,
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'documents' and column_name = 'doc_type') as step7_doc_type,
  exists (select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'documents' and column_name = 'fts') as step7_fts,
  exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and p.proname = 'match_documents_hybrid') as step7_function;
```

If any value is `false`, paste steps 6 and 7 from `schema.sql` into the SQL editor and run them
(step 6 only after the duplicate cleanup). All statements use `if not exists` / `create or replace`,
so re-running them is safe.

## 4. Rollback

The code can go back to the previous `main` without touching the database. To restore the original
798-row table, use `npm run clean-docs -- --restore <file>` with the backup in `AgentJustino/backups/`
(kept locally, not in git).

## Lock down writes (2026-12-16)

`AgentJustino/supabase/migrations/20261216_lock_down_document_writes.sql` makes the anon key
read-only: it drops the anon insert/delete policies and revokes write grants. Uploads then go through
`api/documents.ts` (needs `DOCS_ADMIN_TOKEN` and `SUPABASE_SERVICE_ROLE_KEY` in Vercel), and the
scripts that write need `SUPABASE_SERVICE_ROLE_KEY` in `.env`. The file ends with two check queries.

## English documents (2026-12-17)

`AgentJustino/supabase/migrations/20261217_english_documents.sql` adds English rows next to the
Spanish ones:

- `lang` (`'es'` or `'en'`; existing rows become `'es'`), `source_id` (the Spanish row an English
  row was translated from, deleted with it) and `source_hash` (the Spanish `content_hash` it was
  translated from).
- `fts` is rebuilt in each row's language (Spanish or English stemming).
- `match_documents_hybrid` gets `query_lang` and `match_documents` gets `filter_lang`, both
  defaulting to `'es'`. App versions that don't pass them keep searching only Spanish rows, so the
  migration can run before or after the deploy.

Order: run the migration in the SQL Editor, then `npm run translate-docs` (preview, writes nothing),
then `npm run translate-docs -- --yes`. Until English rows exist, English questions search the
Spanish rows as before. Re-run `translate-docs -- --yes` after uploading new PDFs: it only
translates new or changed chunks.
