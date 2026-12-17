# Justino · Pet travel assistant Mexico ↔ USA

**English** · [Deutsch](README.de.md) · [Español](README.es.md)

<p align="center">
  <img src="MascotaPet.JPG" alt="Justino, the project's pug mascot" width="400"/>
</p>

<p align="center">
  <a href="https://agent-mascota-pet-viajera-mexico-us.vercel.app/?lang=en"><b>Try Justino</b></a>
  ·
  <a href="CURRENT.md">Technical documentation</a>
</p>

Justino is a chat assistant that explains the requirements for **traveling with dogs between Mexico and the United States**, in both directions. Its answers are based only on official documents from **SENASICA**, Mexico's National Service for Agri-Food Health, Safety and Quality.

The project was built for the **META · Gen 1, DEV.F - CPFIA** program of the Government of Mexico.

<p align="center">
  <img src="docs/images/app-en.png" alt="Justino's start screen in English" width="720"/>
</p>

## The problem

- SENASICA's requirements are published on its website, partly as images that search engines do not index, or are sent by email as PDF files.
- The language is technical and hard to follow without customs or veterinary knowledge.
- Missing or expired documents are often discovered at the border or airport.
- Intermediaries charge for information that is free.

## What Justino does

- Answers questions about dogs traveling between Mexico and the USA, in Spanish or English. It replies in the language of the question; the ES | EN switch in the header decides when the question is too short to tell.
- Uses only the loaded SENASICA documents and does not invent costs, deadlines or phone numbers.
- Declines questions outside its scope, such as other animals or other countries.
- Has guardrails: it does not change its rules when asked to, does not help hide a dog or fake documents, gives no medical doses, and does not show an answer with numbers, costs or contacts that are not in the documents.
- Reminds users to confirm the requirements with SENASICA before they travel.

## How it works

Justino uses retrieval-augmented generation (RAG):

1. The SENASICA documents are split into short passages and stored in **Supabase** (Postgres with pgvector), each with a vector embedding.
2. A question is turned into an embedding with `all-MiniLM-L6-v2`, which runs inside the app's server function (Transformers.js).
3. A hybrid search (vector similarity plus full-text search) finds the most relevant passages. Spanish questions search the original documents; English questions search English translations of them (`npm run translate-docs`), or the Spanish ones with added Spanish terms if no translations are stored.
4. An open language model on **Ollama Cloud** (`glm-5.3-flash`, with `gpt-oss:20b` as fallback) writes the answer from those passages only. If no model is available, Justino quotes the relevant passages instead.

**Stack:** React 19, TypeScript, Vite, Material UI, Transformers.js, Ollama Cloud, Supabase (pgvector), Vercel.

## Run it locally

Requirements: **Node.js 22.18 or newer** (24 recommended; `nvm install && nvm use` reads `.nvmrc`), a Supabase project with the documents, and an Ollama Cloud API key with usage credits. A local Ollama install is not needed.

```bash
cd AgentJustino
cp .env.example .env   # set SUPABASE_URL, SUPABASE_ANON_KEY and OLLAMA_API_KEY
npm install
npm run smoke          # checks that the embedding and answer models respond
npm run dev            # http://localhost:5173/
```

Useful commands:

| Command | Purpose |
|---|---|
| `npm test` | Unit tests (no network) |
| `npm run lint` / `npm run typecheck` | ESLint and TypeScript checks |
| `npm run build` | Production build into `dist/` |
| `npm run eval:retrieval` | Measures search quality against a fixed set of questions |
| `npm run translate-docs` | Translates the SENASICA passages to English and stores them with their embeddings |

`/api/health` reports whether any setting is missing, both locally and in production. CI runs lint, typecheck, tests and build on every pull request.

## Deployment

The app runs on **Vercel** with `AgentJustino` as the root directory. Add the variables from `.env.example` under Settings → Environment Variables and redeploy. The go-live checklist, database setup and all configuration options are in [CURRENT.md](CURRENT.md).

## Documentation

- [CURRENT.md](CURRENT.md): architecture, configuration, scripts, deployment and known issues (English).
- [docs/supabase-migrations.md](docs/supabase-migrations.md): database migrations.
- [docs/](docs/): design notes for earlier changes (Ollama migration, RAG improvements).

## Roadmap

- Cover more of the countries for which SENASICA issues pet import and export certificates.
- Add cats and other pets.

## Disclaimer

Justino gives general guidance only. Requirements can change: always confirm them with [SENASICA](https://www.gob.mx/senasica) before you travel.
