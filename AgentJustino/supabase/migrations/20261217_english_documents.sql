-- English versions of the SENASICA documents (2026-12-17).
-- Run once in Supabase Dashboard -> SQL Editor on the live project. Safe to re-run.
-- Run it BEFORE `npm run translate-docs`. The app works before and after it:
--   - existing rows become lang = 'es'; nothing is deleted;
--   - match_documents_hybrid / match_documents get a language parameter that defaults to 'es',
--     so an app version without it keeps searching only the Spanish rows.
-- English rows point at their Spanish row (source_id) and are deleted with it. source_hash is the
-- Spanish content_hash they were translated from: translate-docs re-translates when it changes.

begin;

set local search_path = public, extensions;

-- 1) Language of each row.
alter table public.documents add column if not exists lang text not null default 'es';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'documents_lang_check') then
    alter table public.documents add constraint documents_lang_check check (lang in ('es', 'en'));
  end if;
end $$;

-- 2) Link from a translation to its Spanish source.
alter table public.documents
  add column if not exists source_id uuid references public.documents(id) on delete cascade;
alter table public.documents add column if not exists source_hash text;

create unique index if not exists documents_source_lang_key
  on public.documents (source_id, lang) where source_id is not null;
create index if not exists documents_lang_idx on public.documents (lang);

-- 3) Full-text search in each row's own language (was Spanish for every row).
drop index if exists public.documents_fts_idx;
alter table public.documents drop column if exists fts;
alter table public.documents
  add column fts tsvector generated always as (
    to_tsvector(case lang when 'en' then 'english'::regconfig else 'spanish'::regconfig end, content)
  ) stored;
create index documents_fts_idx on public.documents using gin (fts);

-- 4) Search functions with a language parameter (default 'es' = the old behavior).
drop function if exists public.match_documents_hybrid(text, vector, int, boolean, int);
create or replace function public.match_documents_hybrid(
  query_text text,
  query_embedding vector(384),
  match_count int default 10,
  include_directory boolean default false,
  rrf_k int default 20,
  query_lang text default 'es'
)
returns table (id uuid, content text, similarity float, score float)
language sql
stable
set search_path = public, extensions
as $$
  with candidates as (
    select d.id, d.content, d.embedding, d.fts
    from public.documents d
    where d.lang = query_lang
      and (include_directory or d.doc_type <> 'directory')
  ),
  query as (
    select websearch_to_tsquery(
      case query_lang when 'en' then 'english'::regconfig else 'spanish'::regconfig end,
      query_text
    ) as q
  ),
  semantic as (
    select c.id, row_number() over (order by c.embedding <=> query_embedding) as rank
    from candidates c
    order by c.embedding <=> query_embedding
    limit match_count * 2
  ),
  full_text as (
    select c.id, row_number() over (order by ts_rank_cd(c.fts, query.q) desc) as rank
    from candidates c, query
    where c.fts @@ query.q
    order by ts_rank_cd(c.fts, query.q) desc
    limit match_count * 2
  )
  select c.id,
         c.content,
         1 - (c.embedding <=> query_embedding) as similarity,
         coalesce(1.0 / (rrf_k + s.rank), 0) + coalesce(1.0 / (rrf_k + f.rank), 0) as score
  from semantic s
  full outer join full_text f on f.id = s.id
  join candidates c on c.id = coalesce(s.id, f.id)
  order by score desc
  limit match_count;
$$;

grant execute on function public.match_documents_hybrid(text, vector, int, boolean, int, text) to anon, authenticated;

drop function if exists public.match_documents(vector, int);
create or replace function public.match_documents(
  query_embedding vector(384),
  match_count int default 3,
  filter_lang text default 'es'
)
returns table (id uuid, content text, similarity float)
language sql
stable
set search_path = public, extensions
as $$
  select d.id, d.content, 1 - (d.embedding <=> query_embedding) as similarity
  from public.documents d
  where d.lang = filter_lang
  order by d.embedding <=> query_embedding
  limit match_count;
$$;

grant execute on function public.match_documents(vector, int, text) to anon, authenticated;

commit;

-- PostgREST caches function signatures: reload it so the new parameters work right away.
notify pgrst, 'reload schema';

-- Checks:
-- select lang, count(*) from public.documents group by lang;            -- before translate-docs: only es
-- select count(*) from public.match_documents_hybrid('vacuna rabia', (select embedding from public.documents limit 1));
