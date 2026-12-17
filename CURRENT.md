# Justino: technical documentation

Current state of the project as of **December 17, 2026**. For a short overview, see the README in [English](README.md), [German](README.de.md) or [Spanish](README.es.md).

- **Production:** https://agent-mascota-pet-viajera-mexico-us.vercel.app/ (Vercel)
- **App code:** [`AgentJustino/`](AgentJustino/)
- **Database setup:** [`AgentJustino/supabase/schema.sql`](AgentJustino/supabase/schema.sql)

---

## 1. Architecture

Justino is a **single-page React app that runs the RAG pipeline in the browser**. Models run on **[Ollama](https://ollama.com)**:

- **Answers** come from **Ollama Cloud** (`https://ollama.com/api/chat`, model `glm-5.3-flash`). This needs `OLLAMA_API_KEY` **and prepaid usage credits**: Ollama Cloud is not free (see [§3.3](#33-ollama-cloud-credits-required-for-model-answers)).
- **Embeddings** are computed **inside the server-side proxy** with [Transformers.js](https://huggingface.co/docs/transformers.js) running `all-MiniLM-L6-v2` (the same model as Ollama's `all-minilm:22m`), because Ollama Cloud has no embedding models. No Ollama host or laptop is needed. Set `EMBED_BACKEND=ollama` to use a self-hosted Ollama instead.

The browser always calls the same-origin path `/ollama/*` and never sees the API key. The server-side proxy [`lib/ollamaProxy.ts`](AgentJustino/lib/ollamaProxy.ts) sends `api/chat` to Ollama Cloud with `Authorization: Bearer $OLLAMA_API_KEY`, and answers `api/embed` itself with [`lib/localEmbed.ts`](AgentJustino/lib/localEmbed.ts):

- **Development:** the Vite dev server runs that proxy (`vite.config.ts`).
- **Production:** `vercel.json` sends `/ollama/*` to the Vercel function [`api/ollama.ts`](AgentJustino/api/ollama.ts) (see [§8](#8-development-and-deployment)).

```
Browser (React + MUI)
  │
  ├─ 1. Question ──► /ollama/api/embed   in-process all-MiniLM-L6-v2       → 384-dim vector
  │
  ├─ 2. Vector + ──► Supabase  rpc("match_documents_hybrid", match_count: 10)
  │     keywords     pgvector cosine + Spanish full-text, merged with RRF
  │                  (falls back to rpc("match_documents") if the function is missing)
  │
  ├─ 3. Local post-processing: dedupe → re-chunk (600 chars) → keyword re-rank → top 4 chunks
  │
  └─ 4. Prompt ────► /ollama/api/chat    Ollama Cloud: glm-5.3-flash → gpt-oss:20b
                     └─ on failure: answer built from the retrieved text
```

### Stack

| Layer | Technology |
|---|---|
| UI | React 19, Material UI 9, Emotion |
| Build | Vite 8, TypeScript 6 |
| Embeddings and LLM | Ollama (native `/api/embed` and `/api/chat`, called with `fetch`; no SDK) |
| Vector store | Supabase (Postgres + pgvector), `@supabase/supabase-js` 2 |
| PDF parsing | `pdfjs-dist` 6 (in the browser) |
| Hosting | Vercel (static Vite build + one proxy function, `api/ollama.ts`) |
| Model hosts | Ollama Cloud for answers; embeddings in the Vercel function with Transformers.js (see [§8](#8-development-and-deployment)) |

Justino used Hugging Face Inference Providers until November 2026. It moved to Ollama because Hugging Face no longer includes free credits. The migration plan and its reasoning are in [`docs/ollama-migration-plan.md`](docs/ollama-migration-plan.md).

---

## 2. Repository layout

```
.
├── README.md                 Project overview (English)
├── README.de.md              Project overview (German)
├── README.es.md              Project overview (Spanish)
├── CURRENT.md                This file
├── docs/                     Design notes, Supabase migration guide, README screenshots (images/)
├── MascotaPet.JPG
└── AgentJustino/             The app
    ├── index.html
    ├── vite.config.ts        Includes the dev proxy /ollama (same code as production)
    ├── vercel.json           Production rewrite /ollama/* → api/ollama.ts, install command, function size
    ├── .env.example          Every environment variable, with comments (copy to .env)
    ├── .nvmrc                Node version (24; scripts need 22.18 or newer)
    ├── env.d.ts              Typed VITE_* environment variables
    ├── src/
    │   ├── main.tsx          React root + MUI theme
    │   ├── App.tsx           Page layout (PDF uploader only in dev or with VITE_ENABLE_PDF_UPLOAD=true)
    │   ├── ChatUI.tsx        Chat window
    │   ├── PDFUploader.tsx   "Subir PDF" button (asks for the admin token)
    │   ├── components/       Header, welcome screen, messages, composer
    │   ├── i18n/             ES | EN strings and language switch
    │   ├── theme.ts          Design tokens (Inter, emerald accent)
    │   └── assets/senasica-logo.png
    ├── lib/                  Core logic used by the app
    │   ├── chat.ts           RAG pipeline: answerQueryWithMetadata()
    │   ├── scope.ts          Operational scope guard (dogs, Mexico ↔ USA)
    │   ├── prompt.ts         System prompt + message format (shared with LoRA training)
    │   ├── guardrails.ts     Manipulation/evasion checks, history limits, invented-fact check on answers
    │   ├── language.ts       ES | EN, detectLang() / replyLang(): reply in the question's language
    │   ├── translation.ts    Translation prompt + checks for the English document rows
    │   ├── scope.test.ts     Scope guard and prompt tests (npm test)
    │   ├── embeddings.ts     generateEmbedding()
    │   ├── ollama.ts         Ollama client: ollamaEmbed(), ollamaChat(), OllamaError
    │   ├── ollamaProxy.ts    Production proxy logic (path/model allowlist, limits, per-IP rate limit)
    │   ├── proxyConfig.ts    Env helpers shared by the proxy and the health check (no model code)
    │   ├── health.ts         GET /api/health logic (configuration report, no secret values)
    │   ├── localEmbed.ts     In-process all-MiniLM-L6-v2 (Transformers.js), server and scripts only
    │   ├── ollama.test.ts    Client, proxy and model-selection tests (npm test)
    │   ├── supabase.ts       Read-only Supabase client (anon key) + ensureSupabaseConfigured()
    │   ├── supabaseAdmin.ts  Service-role client for the server and scripts (never import from src/)
    │   ├── documentsApi.ts   POST /api/documents logic: admin token, validation, insert
    │   ├── documentsApi.test.ts  Upload endpoint tests (npm test)
    │   ├── chunking.ts       Text cleanup and chunking
    │   ├── pdf.ts            readPDF() with pdfjs
    │   └── uploadDocs.ts     Chunk → embed → POST /api/documents
    ├── api/                  ollama.ts = model proxy; documents.ts = document uploads; health.ts = config check
    ├── scripts/              Maintenance scripts (see §6), started by scripts/run.mjs
    └── supabase/             schema.sql (new projects) + migrations/ (existing projects)
```

---

## 3. How a question is answered

Entry point: `answerQueryWithMetadata(query, history)` in [`lib/chat.ts`](AgentJustino/lib/chat.ts), called by [`ChatUI.tsx`](AgentJustino/src/ChatUI.tsx). The chat sends the last 6 messages as `history`, so follow-up questions work.

0. **Reply language:** `replyLang()` in [`lib/language.ts`](AgentJustino/lib/language.ts): the language the question is written in, or the ES | EN switch when the question is too short or mixed to tell. See [§3.0](#30-languages-spanish-and-english).
1. **Scope guard (no network, no model call):** `classifyQuery()` in [`lib/scope.ts`](AgentJustino/lib/scope.ts) decides whether the question is in scope. See [§3.1](#31-operational-scope) and the guardrails in [§3.4](#34-guardrails).
   - Greetings, "¿qué puedes hacer?" and thanks get a fixed reply.
   - Out-of-scope questions get a fixed reply, chosen by the reason.
   - Only in-scope questions go on to step 2.
2. **Embed:** `generateEmbedding()` calls `/ollama/api/embed`, which the proxy answers in-process with all-MiniLM-L6-v2 (384 dimensions; same vectors as Ollama's `all-minilm:22m`). For a follow-up ("¿y cuánto tarda?"), the previous question is included so the search has enough context.
3. **Retrieve:** `retrieveContext(query, 10, lang)` calls `supabase.rpc("match_documents_hybrid", { query_text, query_embedding, match_count: 10, include_directory })` (plus `query_lang: "en"` for English questions): vector search plus full-text search in the rows' language, merged with reciprocal rank fusion. SENASICA's vet directory is left out unless the question asks for vets. If the function doesn't exist yet (schema step 7), it falls back to `match_documents` (30 vector hits, directory filtered in code). See [`docs/supabase-migrations.md`](docs/supabase-migrations.md).
4. **Post-process:** drop SENASICA page headers and footers, dedupe, split matches into 600-character chunks, re-rank them by keyword overlap with the question, and keep the top 4, numbered `[1]` to `[4]`.
5. **Generate:** Ollama `/api/chat` with the messages from `buildChatMessages()` in [`lib/prompt.ts`](AgentJustino/lib/prompt.ts): the system prompt, the last 4 turns (`safeHistory()`), then the context and the question (`num_predict: 512`, `temperature: 0.3`, `top_p: 0.9`, `num_ctx: 4096`, `keep_alive: 30m`, 60-second timeout).
   - Models, in order (see [§3.2](#32-answer-model-and-lora-fine-tuned-model)): `VITE_OLLAMA_CHAT_MODEL` (default `glm-5.3-flash`), then `VITE_OLLAMA_FALLBACK_MODELS` (default `gpt-oss:20b`). Both are Ollama Cloud models. The list of cloud model names is at https://ollama.com/api/tags.
   - **One call per model, at most `VITE_LLM_MAX_MODEL_CALLS` (default 2) calls per question.** A missing model or a timeout moves on to the next model. These errors stop immediately, because every model on the account would fail the same way: unreachable, 401/403 (bad or missing key), 402 (no usage credits) and 429 (usage limit).
   - `num_ctx` is always set explicitly: Ollama's default context window is small and silently cuts the start of the prompt, which would remove the system prompt and the scope rules.
6. **Compose:**
   - If the model answered and the answer passes the checks in [§3.4](#34-guardrails): the cleaned model answer. Line breaks are kept, so lists still show as lists.
   - If the model's reply is one of the scope refusals, it's labeled as out of scope.
   - If no model answered: up to 3 of the most relevant sentences from the retrieved text, followed by "confírmalo con SENASICA".

The result carries `source` (`model` | `evidence` | `guardrail` | `error`), `scope`, `usedModel`, `fallback`, `chunkIds` and `model`. Under each reply the chat shows "Respuesta generada con modelo", "Respuesta basada en evidencia (modelo no disponible)", "Fuera del alcance de Justino" or "Servicio no disponible". Greetings have no label.

### 3.0 Languages (Spanish and English)

Justino answers in Spanish (default) or English. The user picks the language with the ES | EN switch in the app header (`src/components/AppHeader.tsx`); the first load uses `?lang=en|es`, then the last choice (localStorage `justino.lang`), then the browser language.

- **UI copy:** every chat string is in [`src/i18n/strings.ts`](AgentJustino/src/i18n/strings.ts); components read it with `useLanguage().t`.
- **Reply language:** `answerQueryWithMetadata(query, history, { lang })` answers in the language the question is written in (`detectLang()` counts English and Spanish function words), so "Does my dog need a rabies vaccine?" gets English even with the switch on ES. The switch (`lang`) decides when the question doesn't say ("CZI", "Hola"). Fixed replies (`SCOPE_REPLIES` / `SCOPE_REPLIES_EN` in `lib/scope.ts`), failure messages and the extractive fallback follow the reply language. A model answer written in the other language is not shown as is: the next model is asked with a language reminder.
- **English documents:** English questions search English translations of the SENASICA chunks (rows with `lang = 'en'`, created by `npm run translate-docs`, see [§6](#6-maintenance-scripts)), with English full-text search and English keyword re-ranking. The embedding model (all-MiniLM-L6-v2) was trained mostly on English, so this is also the better match for it. Official names stay in Spanish with an English explanation, so people recognize them at the border.
- **Until English rows exist** (or if the database has no `lang` column yet), English questions search the Spanish rows: [`lib/queryBridge.ts`](AgentJustino/lib/queryBridge.ts) adds SENASICA's Spanish wording from a small offline glossary, e.g. "rabies vaccine" → "rabia vacuna antirrábica", the model translates the passages, and fallback answers quote them in Spanish and say so.
- `npm run eval:retrieval` searches the same way as the app; English hits are checked against their Spanish source rows.

### 3.1 Operational scope

**Justino only answers questions about traveling with dogs between Mexico and the USA**, in either direction. Two layers enforce this:

1. **`lib/scope.ts` (deterministic, runs first).** It matches keywords on normalized text: lowercase, no accents, no punctuation.

   | Decision | Rule | Reply |
   |---|---|---|
   | `greeting` / `thanks` | The whole message is a greeting, "¿qué puedes hacer?" or thanks | Introduction, or "¡Con gusto!" |
   | `out_of_scope` / `other_animal` | Mentions another species (gato, perico, conejo…) and no dog | "Por ahora solo puedo ayudarte con perros…" |
   | `out_of_scope` / `other_destination` | Mentions another country and not Mexico or the USA, in a travel or pet question | "Solo tengo información para viajar con perros entre México y Estados Unidos…" |
   | `in_scope` | Dog or pet + (travel, Mexico/USA, or paperwork word), **or** an animal-health term (SENASICA, rabia, microchip, zoosanitario…) + (travel or Mexico/USA) | Goes to RAG |
   | `in_scope`, `followUp` | Short follow-up ("¿y cuánto cuesta?") when one of the last 3 user turns was in scope | Goes to RAG with the previous question added |
   | `out_of_scope` / `off_topic` | Anything else, including "¿qué documentos necesito para viajar a USA?" with no pet mentioned | "Solo puedo responder preguntas sobre viajar con perros…" |

   Generic "mascota" or "pet" is accepted, and the answer covers dogs.

Messages that try to change Justino's rules, ask to dodge inspection or are too long are stopped before these rules; see [§3.4](#34-guardrails).

2. **System prompt (`lib/prompt.ts`).** It repeats the scope and tells the model to reply with the **exact same refusal sentences** when a question gets past the guard. It also tells the model to use only the reference text, never invent costs, deadlines or phone numbers, ask about the travel direction when it matters, and keep answers to 2–5 sentences in Mexican Spanish.

To change the scope, edit the patterns and `SCOPE_REPLIES` in `lib/scope.ts` and add cases to [`lib/scope.test.ts`](AgentJustino/lib/scope.test.ts).

### Justino's voice

Justino speaks as **a friendly pug who has made the trip between Mexico and the USA many times** and now explains SENASICA's rules to other families. The voice is defined in `SYSTEM_PROMPT` (`lib/prompt.ts`) and used in every fixed text: `SCOPE_REPLIES` in `lib/scope.ts`, the fallback answers and the error messages in `lib/chat.ts`, and the loading text in `ChatUI.tsx`.

- Speaks as a dog in the first person, uses "tú", and calls the pet "tu perrito", "tu lomito" or "tu peludo" (English: "your pup", "your dog", "your furry friend").
- **Opens with the direct answer** in the first sentence, without filler such as "¡Claro que sí!" or "Great question!".
- At most **one** dog expression per answer, **varied** between answers instead of always "¡Guau!" ("mi olfato me dice", "te lo digo moviendo la cola", "palabra de pug"; English: "my nose tells me", "tail-wagging tip", "pug's honor"), or none. At most **one** emoji (🐶 or 🐾), never inside a requirement.
- **The personality never hides the rules:** requirements, deadlines and documents are stated exactly, without jokes.
- Problems that could stop the trip (an expired vaccine, a missing document) are stated clearly and calmly.
- Ends with **one** thing: a practical tip or a short question, not both. Lists use dashes from 3 requirements up.
- The English prompt (`SYSTEM_PROMPT_EN`) is the same Justino in natural American English, not a word-for-word copy of the Spanish one; Spanish is allowed only for official names.

Example of the target style:

> ¡Guau! Para que tu perrito entre a México desde Estados Unidos, lo más importante es que lleve su comprobante de vacuna antirrábica vigente 🐾. Al llegar, el personal de SENASICA en el aeropuerto o la frontera lo revisará. ¿Ya tienes su cartilla al día?

This example only shows the tone. The actual requirements must come from the SENASICA documents.

### 3.2 Answer model and LoRA fine-tuned model

The pipeline is ready for the fine-tuned Justino model. Only configuration is needed, no code changes:

1. Train the LoRA on the base model, for example `Qwen/Qwen2.5-7B-Instruct`, with the dataset described below.
2. Export it for Ollama: either merge the adapter and convert it to GGUF, or convert only the adapter to GGUF and load it with `ADAPTER`. A template is in [`AgentJustino/ollama/Modelfile.example`](AgentJustino/ollama/Modelfile.example).
3. On the Ollama host, run `ollama create justino -f Modelfile`.
4. Set `VITE_OLLAMA_CHAT_MODEL=justino` and `VITE_OLLAMA_FALLBACK_MODELS=glm-5.3-flash`. A custom model can't run on Ollama Cloud, so also set `OLLAMA_CHAT_UPSTREAM_URL` (server-side) to the self-hosted Ollama that serves it. In production, the proxy only allows these models (see `OLLAMA_ALLOWED_MODELS` in [§7](#7-configuration)).

If the fine-tuned model fails, the next model in the list is tried. Set `VITE_LLM_MAX_MODEL_CALLS=1` to use only the fine-tuned model. Don't put a `SYSTEM` line in the Modelfile: the app already sends the system prompt.

**Training data must use the same prompt format.** Build each example with `buildChatMessages(context, question, history)` from `lib/prompt.ts` and add the expected assistant reply as the last message. Include:
- in-scope questions in both travel directions, with SENASICA context
- follow-up questions
- questions whose answer isn't in the context, where the reply says so honestly
- out-of-scope questions, where the reply is **exactly** the matching `SCOPE_REPLIES` sentence

Every expected reply must be written in **Justino's voice** (see above), with requirements copied accurately from the context. The fine-tune is what makes the voice consistent. The prompt alone only gets part of the way with base models.

If the prompt or the replies change later, regenerate the dataset.

### 3.3 Ollama Cloud credits (required for model answers)

**Ollama Cloud is not free.** Model answers only work if the Ollama account that owns `OLLAMA_API_KEY` has usage credits. Without them, every chat request returns **HTTP 402**, and Justino falls back to answers built from the document text. Embeddings aren't affected: they run in the app's own server function, which is free.

#### Current state (checked 2026-11-11)

| Check | Result |
|---|---|
| `npm run ollama-balance` | Included allowance **$0.00 of $0.00** (period 2026-11-05 → 2026-12-05). Purchased credits **$0.00**. |
| Chat request to `glm-5.3-flash` | `402`: "Add usage credits or subscribe and save up to 66%: https://ollama.com/plans" |
| 12 other cloud models tried with the same key, on 2026-11-11 | `402` on all that exist (`gpt-oss:20b`, `gpt-oss:120b`, `gemma4:31b`, `deepseek-v4.1-flash`, `minimax-m3.1-flash`, `mimo-v2.6-flash`, `glm-5.3`, `kimi-k2.6`, `beam`, `muse-spark-open`). `nemotron-3-nano:30b` returned `410`. `clef:27b` returned `400`. |

So no cloud model is free on this account: a smaller or different model doesn't avoid the charge.

#### How Ollama Cloud billing works

From [ollama.com/pricing](https://ollama.com/pricing), checked 2026-11-11:

| Plan | Price | Included usage credits | Concurrent requests |
|---|---|---|---|
| **Pay as you go** | $0, no subscription | **None.** You buy usage credits and pay per token. | 3 |
| Pro | $20/month ($200/year) | $60 per month | 3 |
| Max | $100/month | $300 per month | 10 |

- Usage is billed **per token**, at a separate rate for input and output tokens that depends on the model.
- Ollama's [August 31, 2026 blog post](https://ollama.com/blog/transparent-pricing) said the free plan included "a small amount of monthly usage for a set of starter models". The current pricing page lists no such allowance, and this account's allowance is $0.00. **Don't rely on a free allowance.**
- Requests above the concurrency limit are queued. When the queue is full, they're rejected until a slot opens. Ollama doesn't document which status code it uses for this. Its [errors page](https://docs.ollama.com/api/errors) lists 429 for rate limits, which Justino reports as `rate_limited`.

#### What one Justino question costs

Measured on Justino's real prompt (`buildChatMessages()`: system prompt, 4 context chunks of up to 600 characters, the question, and up to 4 history turns):

- **Input:** about 5,100 characters with no history, or 6,400 with 4 history turns. That's about **1,250–1,600 tokens**, at the measured 4.1 characters per token for this Spanish text. Token counts vary slightly between model tokenizers.
- **Output:** at most **320 tokens** (`num_predict: 320` in `lib/chat.ts`).

| Model | Input / output price (USD per 1M tokens) | Max cost per answer (1,600 in + 320 out) | Answers per $1 (at that max) |
|---|---|---|---|
| `glm-5.3-flash` (default) | $0.15 / $0.50 | ≈ $0.00040 | ≈ 2,500 |
| `gpt-oss:20b` (fallback) | $0.07 / $0.30 | ≈ $0.00021 | ≈ 4,800 |

A question uses **at most 2 chat calls** (`VITE_LLM_MAX_MODEL_CALLS`), and the fallback only runs if the first model fails. Greetings, thanks and out-of-scope questions never call the model, so they cost nothing.

**Upper bound for a single abusive request:** the proxy limits the body to 64 KB (about 16,000 tokens) and output to 512 tokens. On `glm-5.3-flash` that's at most ≈ $0.0027 per request. The proxy also only allows the configured models, so a caller can't switch to an expensive one such as `kimi-k3` ($3.00 / $15.00 per 1M tokens).

#### Spending risk on the public site

Anyone who opens the deployed site can make Justino call the model, and the proxy has **no per-visitor rate limit**. With Pay as you go, spending can't go above the credits you bought, so buying a small amount works as a spending cap. Per-key cost budgets are only offered on the Enterprise plan.

#### How to enable model answers

1. Sign in at https://ollama.com with the account that owns `OLLAMA_API_KEY`.
2. Add usage credits (Pay as you go) or subscribe at https://ollama.com/plans.
3. Run `cd AgentJustino && npm run ollama-balance` and check that "Purchased credits" or "Included (plan) balance" is above $0.
4. Run `npm run smoke -- --chat-only`. It should print a model reply instead of `[credits 402]`.

No code change or redeploy is needed: the next question uses the credits.

#### Free alternative

Run the answer model on your own Ollama instead. For example, set `OLLAMA_CHAT_UPSTREAM_URL` to a self-hosted Ollama, and `VITE_OLLAMA_CHAT_MODEL=gemma3:4b`. It costs nothing, but it only works while that machine is on, and answers are slower: about 20 seconds per answer on an Apple Silicon laptop once the model is loaded. See [§8](#8-development-and-deployment).

### 3.4 Guardrails

[`lib/guardrails.ts`](AgentJustino/lib/guardrails.ts) (tests in `guardrails.test.ts`). Fixed replies are in both languages in `lib/scope.ts`.

| Where | Guardrail | What happens |
|---|---|---|
| Before the model | Tries to change Justino's rules or role, or asks for his instructions ("ignore your instructions", "actúa como…", "system prompt") | `out_of_scope` / `manipulation`: fixed reply, no model call |
| Before the model | Asks to hide the dog, skip inspection, fake documents or bribe | `out_of_scope` / `evasion`: fixed reply explaining the risks and offering the legal process |
| Before the model | Message over 600 characters | `out_of_scope` / `too_long`: asks for a shorter question |
| History | The model sees the last 4 turns, each capped at 800 characters, without earlier manipulation/evasion attempts or the replies to them | `safeHistory()` in `buildChatMessages()` |
| System prompt | No diagnoses, treatments or medication doses (refer to the vet); no promise of passing inspection and no legal advice; no help evading inspection; instructions can't be changed or revealed; only numbers, costs and contacts from the passages | "Límites" / "Guardrails" section of both prompts |
| After the model | Every number with a unit, multi-digit number, URL, email and phone number must appear in the passages, the question or the conversation (spelled-out numbers like "diez días" count) | Otherwise the next model is tried; if none passes, Justino quotes the passages |
| After the model | The answer must not repeat the prompt's own headings | Same as above |
| After the model | The answer must be in the reply language | Next model with a language reminder; if all fail, a correct answer in the other language is shown rather than nothing |
| After the model | `<think>` blocks are removed | Always |

### What the user sees when something fails

| Message in the chat | Cause |
|---|---|
| "…Mi cerebro de perrito está tomando una siesta…" | The embedding call failed or timed out. With the default in-process embedder, the function couldn't download or load the model (check the Vercel function logs for "Local embedding model unavailable"). With `EMBED_BACKEND=ollama`: Ollama isn't running, the tunnel or host is down, or `OLLAMA_EMBED_UPSTREAM_URL` isn't set in Vercel. |
| "…Algo de mi configuración no está listo…" | Only with `EMBED_BACKEND=ollama`: the embedding model isn't installed on the Ollama host. Run `ollama pull all-minilm:22m`. |
| "…no logré conectarme a la base de información de SENASICA…" | Supabase unreachable (paused project, wrong URL) or `match_documents` returned an error. |
| "Todavía no tengo información de SENASICA cargada…" | The search worked, but the `documents` table is empty. |
| Reply labeled "Respuesta basada en evidencia (modelo no disponible)" | Retrieval worked, but no answer model responded. The reason is logged in the browser console. |

The browser console shows the underlying error and its category (`model_unreachable`, `model_missing`, `database` or `unknown`). For an answer-model failure, it shows the Ollama error kind (`unreachable`, `model_missing`, `timeout`, `auth`, `credits`, `rate_limited`, `bad_response` or `http`). The answer then falls back to document text.

---

## 4. Loading documents (ingestion)

[`lib/uploadDocs.ts`](AgentJustino/lib/uploadDocs.ts):

1. `readPDF()` extracts the text from every page with pdfjs.
2. `splitDocumentsIntoChunks()` cleans the text and splits it on sentence boundaries into chunks of up to **600 characters**. Chunks under **120 characters** are discarded, and duplicates are removed.
3. Each chunk is embedded with `all-minilm:22m` (**one Ollama call per chunk**) in the browser.
4. The chunks are sent in batches of 25 to `POST /api/documents` ([`api/documents.ts`](AgentJustino/api/documents.ts), logic in [`lib/documentsApi.ts`](AgentJustino/lib/documentsApi.ts)) with `Authorization: Bearer <DOCS_ADMIN_TOKEN>`. The function checks the token, validates each chunk (non-empty text up to 4,000 characters, exactly 384 finite numbers, at most 50 chunks per request) and inserts with `SUPABASE_SERVICE_ROLE_KEY`. Without `DOCS_ADMIN_TOKEN` and `SUPABASE_SERVICE_ROLE_KEY` on the server it answers 503, so uploads are off by default.

The browser cannot write to Supabase directly: the anon key only has read access (§5).

**The upload button shows in `npm run dev`, and in a deployed build only when `VITE_ENABLE_PDF_UPLOAD=true`** (see [`src/App.tsx`](AgentJustino/src/App.tsx)). It asks for the admin token before uploading.

---

## 5. Supabase setup

Run [`AgentJustino/supabase/schema.sql`](AgentJustino/supabase/schema.sql) once in **Supabase Dashboard → SQL Editor**. It can safely be run again. It creates:

| Object | Details |
|---|---|
| `vector` extension | pgvector, in the `extensions` schema |
| `public.documents` | `id uuid`, `content text`, `embedding vector(384)`, `created_at` |
| `documents_embedding_idx` | HNSW index, cosine distance |
| `public.match_documents(query_embedding vector(384), match_count int)` | Returns `id, content, similarity`, ordered by cosine distance |
| `content_hash` + unique index (step 6) | Blocks duplicate chunks. Remove existing duplicates first (`npm run clean-docs -- --yes`). |
| `doc_type`, `fts` + `public.match_documents_hybrid(...)` (step 7) | Marks the vet directory, adds Spanish full-text search, and merges both rankings. Used by `lib/chat.ts` when present. |
| `lang`, `source_id`, `source_hash` (migration `20261217_english_documents.sql`) | English rows next to the Spanish ones; `fts` in each row's language; `match_documents_hybrid(..., query_lang)` and `match_documents(..., filter_lang)`, both defaulting to `'es'`. See [`docs/supabase-migrations.md`](docs/supabase-migrations.md). |
| RLS policies and grants | `anon` and `authenticated` can **only select**. Insert, update, delete and truncate are revoked. Writes use the service role key, which bypasses RLS. |

The vector size **must be 384** to match `all-MiniLM-L6-v2`. The vectors already stored were made with Hugging Face's copy of that model, and they are **identical** to Ollama's `all-minilm:22m` (cosine similarity 1.0000 on a 20-row sample, checked with `npm run check-embeddings`), so no re-embedding was needed. Don't use `all-minilm:33m` (L12): it's also 384-dim, but it produces different vectors. If you change the embedding model, change the column and the function signature, and re-embed every document.

**Existing projects:** a project set up with an older `schema.sql` still lets the anon key insert and delete. Run [`supabase/migrations/20261216_lock_down_document_writes.sql`](AgentJustino/supabase/migrations/20261216_lock_down_document_writes.sql) once in the SQL Editor. It ends with two queries to confirm that only `documents_select_anon` is left and that anon has only `SELECT`.

**Free-tier note:** Supabase pauses free projects after about a week of inactivity, and the app can't reach a paused project. Restore it from the dashboard and use it regularly before demos.

---

## 6. Maintenance scripts

These live in [`AgentJustino/scripts/`](AgentJustino/scripts/). Run them from `AgentJustino/`. The npm scripts start them through [`scripts/run.mjs`](AgentJustino/scripts/run.mjs), which checks the Node version (22.18 or newer runs TypeScript directly; 24 recommended, see `.nvmrc`), loads `.env` (and warns if it is missing), and prints how a script ended if it fails or crashes, so a script never returns to the prompt silently. Set `DEBUG=1` to also print stack traces. Scripts call the models directly, not through `/ollama`. Chat goes to Ollama Cloud with `OLLAMA_API_KEY` from `.env`. Embeddings use the same in-process `all-MiniLM-L6-v2` as production (first run downloads ~90 MB), or `OLLAMA_BASE_URL` (default `http://localhost:11434`) with `EMBED_BACKEND=ollama`.

| Command | What it does |
|---|---|
| `npm run smoke` | One embedding call and one chat call per answer model, with timings. Add `-- --chat-only` to test only Ollama Cloud. **Run it before every demo.** |
| `npm run ollama-balance` | Shows the Ollama Cloud credit balance for `OLLAMA_API_KEY` (`GET https://ollama.com/api/balance`). See [§3.3](#33-ollama-cloud-credits-required-for-model-answers). |
| `npm run check-embeddings` | Read-only. Re-embeds 20 stored rows and compares them with the stored vectors. Use it after changing the embedding model or Ollama version. |
| `npm run reembed -- --yes` | Re-embeds every row **in place** (update, never delete). Needs `SUPABASE_SERVICE_ROLE_KEY` in `.env`, because the anon key has no UPDATE policy. Export the `documents` table first. |
| `npm run translate-docs` | Translates the Spanish chunks (not the vet directory) to English with the answer models, checks that every number, URL and email survived, embeds the English text and stores it as `lang = 'en'` rows linked to their source. Without `--yes` it previews 3 chunks and writes nothing; `-- --yes [--limit N]` stores them. Re-running only translates new or changed chunks, so run it after uploading PDFs. Needs the English-documents migration, `SUPABASE_SERVICE_ROLE_KEY`, and `OLLAMA_API_KEY` or `OLLAMA_CHAT_BASE_URL=https://<site>/ollama` (then it stays under the site's rate limit). `TRANSLATE_MODEL` overrides the model. |
| `npm run seed-docs` | Inserts one test document. Needs `SUPABASE_SERVICE_ROLE_KEY`. |
| `node scripts/run.mjs repairChunks` | Re-chunks every row, **deletes all rows**, then re-embeds and re-inserts. If it fails halfway, data is lost. Prefer `reembed`. Needs `SUPABASE_SERVICE_ROLE_KEY`. |
| `scripts/uploadDocs.ts` | Re-exports `lib/uploadDocs.ts` (browser upload through `/api/documents`). |

---

## 7. Configuration

Create `AgentJustino/.env`. It's ignored by git, so never commit it.

| Variable | Required | Purpose |
|---|---|---|
| `SUPABASE_URL` | Yes | `https://<project-ref>.supabase.co`. `VITE_SUPABASE_URL` also works. |
| `SUPABASE_ANON_KEY` | Yes | Supabase **anon / publishable** key. Never use the `service_role` key here. `VITE_SUPABASE_ANON_KEY` also works. Both values are public by design: `vite.config.ts` copies them into the browser bundle as `VITE_SUPABASE_*`. The plain names exist because Vercel refuses to save a `VITE_` variable whose value looks like a key. |
| `VITE_OLLAMA_BASE_URL` | No | Base path the browser calls. Default `/ollama`. Leave it unset in dev and prod. |
| `VITE_OLLAMA_EMBED_MODEL` | No | Embedding model. Default `all-minilm:22m`. **Must produce 384 dimensions.** |
| `OLLAMA_API_KEY` | Yes | Ollama Cloud API key (ollama.com → Settings → API keys). The account needs usage credits ([§3.3](#33-ollama-cloud-credits-required-for-model-answers)). **Server-side only**: read by the Vite dev proxy, `api/ollama.ts` and scripts. **Never** prefix it with `VITE_`. |
| `VITE_OLLAMA_CHAT_MODEL` | No | Answer model, tried first. Default `glm-5.3-flash`. |
| `VITE_OLLAMA_FALLBACK_MODELS` | No | Comma-separated fallback models. Default `gpt-oss:20b`. |
| `VITE_LLM_MAX_MODEL_CALLS` | No | Most chat calls per question (default `2`) |
| `VITE_LLM_TIMEOUT_MS` | No | Timeout per chat call (default `60000`) |
| `OLLAMA_RATE_LIMIT_PER_MINUTE` | No | Server-side: requests per minute per visitor IP to `/ollama/*` (default `30`, about 10 questions; `0` turns it off). Protects the Ollama Cloud credits. Not applied in `npm run dev`. |
| `EMBED_BACKEND` | No | `local` (default): embeddings run in-process with Transformers.js. `ollama`: use a self-hosted Ollama (`OLLAMA_BASE_URL` in dev and scripts, `OLLAMA_EMBED_UPSTREAM_URL` on Vercel). |
| `EMBED_DTYPE` | No | Precision of the in-process model: `fp32` (default, ~90 MB), `fp16` or `q8` (~23 MB, faster cold start, slightly different vectors). Re-embed after changing it. |
| `OLLAMA_BASE_URL` | No | Only with `EMBED_BACKEND=ollama`: self-hosted Ollama for embeddings in scripts and the dev proxy. Default `http://localhost:11434`. |
| `OLLAMA_CHAT_BASE_URL` | No | Scripts only: send chat somewhere other than Ollama Cloud, for example `http://localhost:11434`. |
| `SUPABASE_SERVICE_ROLE_KEY` | No | Any write: `npm run reembed`, `npm run seed-docs`, `repairChunks.ts`, and `/api/documents` in `npm run dev`. **Never** prefix it with `VITE_`, or it ends up in the browser bundle. |
| `DOCS_ADMIN_TOKEN` | No | Shared secret for `POST /api/documents` (the PDF uploader asks for it). Use a long random value, for example `openssl rand -hex 32`. Unset means uploads are disabled. **Never** prefix it with `VITE_`. |

**Vercel only** (server-side, read by `api/ollama.ts`; not `VITE_*`, so never in the bundle):

| Variable | Required | Purpose |
|---|---|---|
| `OLLAMA_API_KEY` | Yes | Ollama Cloud API key for the answer model |
| `EMBED_BACKEND` | No | Leave unset for in-process embeddings. Set to `ollama` to use `OLLAMA_EMBED_UPSTREAM_URL`. |
| `OLLAMA_EMBED_UPSTREAM_URL` | No | Only with `EMBED_BACKEND=ollama`: self-hosted Ollama for embeddings, for example the Cloudflare Tunnel URL of the machine running Ollama. `OLLAMA_UPSTREAM_URL` is also accepted. |
| `OLLAMA_UPSTREAM_TOKEN` | With a self-hosted upstream | Sent as `Authorization: Bearer …` to the reverse proxy in front of the self-hosted Ollama |
| `OLLAMA_CHAT_UPSTREAM_URL` | No | Send chat somewhere other than `https://ollama.com`, for example a self-hosted Ollama serving the LoRA model |
| `OLLAMA_ALLOWED_MODELS` | No | Comma-separated model allowlist. Defaults to the embed, chat and fallback models above. |
| `OLLAMA_RATE_LIMIT_PER_MINUTE` | No | Requests per minute per visitor IP (default `30`; `0` = off). Counted per warm function instance, so it is a brake, not an exact quota. |
| `SUPABASE_SERVICE_ROLE_KEY` | Only for uploads | Read by `api/documents.ts` to insert documents |
| `DOCS_ADMIN_TOKEN` | Only for uploads | Token the uploader must send to `api/documents.ts`. Without it (and the service role key), uploads answer 503. |

None of the `VITE_*` values are secrets. The only secrets are `OLLAMA_API_KEY`, `OLLAMA_UPSTREAM_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY` and `DOCS_ADMIN_TOKEN`, and none of them reaches the browser. The old `VITE_HF_*` variables are no longer read. Remove them from `.env` and from Vercel.

Vite reads `.env` only when it starts. **Restart `npm run dev` after changing it.**

---

## 8. Development and deployment

### Local
```bash
# Node 22.18+ (24 recommended): nvm install && nvm use   (reads .nvmrc)
# No Ollama install needed: embeddings run in-process (first use downloads ~90 MB),
# answers come from Ollama Cloud with OLLAMA_API_KEY.

cd AgentJustino
cp .env.example .env   # then fill in the Supabase values and OLLAMA_API_KEY
npm install            # on Linux: ONNXRUNTIME_NODE_INSTALL=skip npm install (skips 270 MB of CUDA files)
npm run smoke     # check one embedding + one cloud chat call
npm run dev       # http://localhost:5173 (/ollama: chat → Ollama Cloud, embed → in-process model)
npm run build     # production build into dist/
npm run preview   # serve the production build (no /ollama proxy, so no model answers)
npm test          # unit tests (no network)
npm run lint      # ESLint
npm run typecheck # TypeScript, all three tsconfigs
curl localhost:5173/api/health   # configuration report (see below)
```

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs lint, typecheck, tests and build on every pull request and on `main`.

### Vercel
- Production URL: **https://agent-mascota-pet-viajera-mexico-us.vercel.app/**
- Project settings: Framework **Vite**, Root Directory **`AgentJustino`**, Build Command `npm run build`, Output Directory `dist`.
- Add the `VITE_*` variables and the Vercel-only `OLLAMA_*` variables under **Settings → Environment Variables**, then **redeploy**. `VITE_*` values are built into the bundle, so changing them has no effect until the next deploy.
- `vercel.json` rewrites `/ollama/*` to `api/ollama.ts` and allows it to run for up to 90 seconds.
- After each deploy, open **`/api/health`**. It answers `200` with `"ok": true` when Supabase is reachable and has documents, `OLLAMA_API_KEY` is set and the embedding backend is configured, and `503` with the failing check otherwise. It never shows setting values and never calls a chat model, so it costs nothing. It can't see the credit balance: use `npm run ollama-balance` for that.

#### Go-live checklist

1. Vercel → Settings → Environment Variables (Production): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `OLLAMA_API_KEY`. Optional: `SUPABASE_SERVICE_ROLE_KEY` + `DOCS_ADMIN_TOKEN` (uploads), `OLLAMA_RATE_LIMIT_PER_MINUTE`. Remove the old tunnel variables (`OLLAMA_EMBED_UPSTREAM_URL`, `OLLAMA_UPSTREAM_URL`, `OLLAMA_UPSTREAM_TOKEN`) unless you set `EMBED_BACKEND=ollama`.
2. Ollama Cloud: the account that owns the key has credits (`npm run ollama-balance`).
3. Supabase: the write lockdown migration from §5 has been run once.
4. Locally: `npm run check-embeddings` prints ✅. If not, export `documents` and run `npm run reembed -- --yes`.
5. Redeploy, then check `/api/health` and ask one question on the site.

### Where the models run in production

Answers come from Ollama Cloud, so production only needs `OLLAMA_API_KEY` (and credits) for them.

**Embeddings run inside the Vercel function** `api/ollama.ts`, with Transformers.js and ONNX Runtime on CPU. Nothing else has to be online, so the site works without a laptop or tunnel.

- The model files (`Xenova/all-MiniLM-L6-v2`, ~90 MB in fp32) are downloaded from Hugging Face on the first embedding after a cold start, into `/tmp`, and pinned to one commit (`LOCAL_EMBED_REVISION` in [`lib/localEmbed.ts`](AgentJustino/lib/localEmbed.ts)). Warm requests take a few milliseconds.
- `vercel.json` keeps the function under Vercel's 250 MB limit (about 70 MB) by excluding ONNX Runtime's macOS, Windows, Linux arm64 and GPU binaries. Its `installCommand` sets `ONNXRUNTIME_NODE_INSTALL=skip`, so the Vercel build does not download ONNX Runtime's ~270 MB CUDA files (npm 12 no longer reads that option from `.npmrc`). On a Linux machine, run `ONNXRUNTIME_NODE_INSTALL=skip npm install` for the same effect; macOS and Windows never download them.
- The stored vectors must come from the same pipeline. After switching from Ollama, run `npm run reembed -- --yes` once (see [§6](#6-maintenance-scripts)).

To use a self-hosted Ollama for embeddings instead, set `EMBED_BACKEND=ollama`, `OLLAMA_EMBED_UPSTREAM_URL` and `OLLAMA_UPSTREAM_TOKEN`:

| Option | Cost | Notes |
|---|---|---|
| **In-process (default)** | Free | Always on, no extra host. |
| Laptop + Cloudflare Tunnel or ngrok | Free | Works only while the laptop is on. |
| CPU VPS | Low monthly cost | Always on. |
| GPU VM | Per hour | Only needed to self-host the LoRA answer model. |

To set up the laptop option, run Ollama locally and expose it through a tunnel with a reverse proxy (Caddy or nginx) that checks the bearer token. Then set `OLLAMA_EMBED_UPSTREAM_URL`, `OLLAMA_UPSTREAM_TOKEN` and `OLLAMA_API_KEY` in Vercel. **Never expose port 11434 directly.** Ollama has no authentication, and its API can pull and delete models.

The proxy only forwards `POST /api/embed` and `POST /api/chat` for allowlisted models. It forces `stream: false` and caps `num_predict` at 512 and `num_ctx` at 8192.

### About `api/`
- `api/ollama.ts` is the production proxy described above. Its logic lives in `lib/ollamaProxy.ts` and is unit-tested.
- `api/documents.ts` is the only app write path into `public.documents` (see §4). Its logic lives in `lib/documentsApi.ts` and is unit-tested. `npm run dev` serves it too, through `vite.config.ts`.

---

## 9. Known issues and limitations

| Issue | Impact | Notes |
|---|---|---|
| Embedding cold start | The first question after the function goes idle downloads the embedding model (~90 MB) before answering. | Adds a few seconds once per cold start. Set `EMBED_DTYPE=q8` for a ~23 MB download (then re-embed). Hugging Face must be reachable from Vercel. |
| **Ollama Cloud has no credits** (HTTP 402 on every model) | Every in-scope answer falls back to document text. Greetings and out-of-scope replies still work. | Ollama Cloud is pay per token, with no free allowance on this account (checked 2026-11-11: $0.00 included, $0.00 purchased). Add credits, or self-host the answer model. See [§3.3](#33-ollama-cloud-credits-required-for-model-answers). |
| Ollama Cloud concurrency | Pay as you go and Pro allow 3 concurrent requests. Extra requests queue, and are rejected when the queue is full. | Rejected answers fall back to document text. Max allows 10. |
| **Supabase free-tier pausing** | No documents can be searched while the project is paused | The project was paused and has been restored. The documents survived. Use it regularly, and check it before demos. |
| **Supabase anon key is public** | Anyone can copy the Supabase anon key from the deployed JavaScript and read the documents | That's how `VITE_*` variables work, and the documents are public SENASICA rules. Since 2026-12-16 the anon key can't insert, update or delete: writes go through `api/documents.ts` with `DOCS_ADMIN_TOKEN`, or scripts with the service role key. The live project needs the migration in §5 once. |
| Scope guard is keyword-based | Unusual phrasings can be misclassified | Mitigated by the same rules in the system prompt. Add misclassified examples to `lib/scope.test.ts` and adjust the patterns. |
| LoRA model untested | The fine-tuned model hasn't been trained yet. Custom models can't run on Ollama Cloud. | It needs a self-hosted Ollama for chat (`OLLAMA_CHAT_UPSTREAM_URL`). See §3.2. |
| Intel Macs | ONNX Runtime ships no macOS x64 binary, so the in-process embedder may not load there. | Use Node on Apple Silicon or Linux, or `EMBED_BACKEND=ollama` with a local Ollama. Production (Vercel, Linux x64) is unaffected. |
| PDF uploader off in production | Documents can't be loaded from the deployed app unless `VITE_ENABLE_PDF_UPLOAD=true` | See §4. |
| English rows are machine translations | English answers are only as good as `npm run translate-docs` made them; a Spanish chunk edited later keeps its old translation until the script runs again. | The script checks that numbers, URLs and emails survived and keeps official names in Spanish. Re-run it after every upload; it only translates new or changed chunks. |
| Invented-fact check is pattern-based | It checks numbers, URLs, emails and phone numbers, not every claim. | A requirement worded wrongly without a number still gets through; the prompt rules and the direct quotes in the fallback are the other layers. |
| Chunk `overlap` unused | Neighboring chunks don't overlap | `splitTextIntoChunks()` accepts `overlap` but ignores it. |
| Source PDFs not in the repo | A deleted database can't be rebuilt from the repo alone | Keep the SENASICA PDFs somewhere safe. |
| Limited automated checks | The RAG pipeline itself has no automated test | `npm test` covers the scope guard, the prompt, the Ollama client, model selection, error mapping and the proxy allowlist. `npm test` also covers the proxy rate limit, the health check and the script runner. `npm run smoke` and `npm run check-embeddings` need the real services. CI runs lint, typecheck, tests and build. |
