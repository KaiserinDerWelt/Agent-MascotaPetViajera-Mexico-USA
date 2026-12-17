import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import type { IncomingMessage } from 'node:http'
import { handleOllamaProxy, type ProxyEnv } from './lib/ollamaProxy.ts'
import { handleHealth, type HealthEnv } from './lib/health.ts'
import { handleDocumentsRequest, type DocumentsEnv } from './lib/documentsApi.ts'

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (chunk) => (data += chunk))
    req.on('end', () => resolve(data))
    req.on('error', reject)
  })
}

/**
 * Dev: serve /ollama/* with the same proxy code as production (api/ollama.ts), so
 * chat goes to Ollama Cloud with OLLAMA_API_KEY added here, server-side, and
 * embeddings run in this process (or go to the local Ollama with EMBED_BACKEND=ollama).
 * The key never reaches the browser.
 */
function ollamaDevProxy(env: ProxyEnv): Plugin {
  return {
    name: 'ollama-dev-proxy',
    configureServer(server) {
      server.middlewares.use('/ollama', async (req, res) => {
        const path = (req.url ?? '').split('?')[0]
        const body = req.method === 'POST' ? await readBody(req) : undefined
        const request = new Request(`http://localhost${req.url ?? ''}`, { method: req.method, body })
        const response = await handleOllamaProxy(request, path, env)
        res.statusCode = response.status
        res.setHeader('Content-Type', response.headers.get('Content-Type') ?? 'application/json')
        res.end(await response.text())
      })
    },
  }
}

/** Dev: serve POST /api/documents with the same code as production (api/documents.ts). */
function documentsDevApi(env: DocumentsEnv): Plugin {
  return {
    name: 'documents-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/documents', async (req, res) => {
        const body = req.method === 'POST' ? await readBody(req) : undefined
        const headers = new Headers()
        if (req.headers.authorization) headers.set('Authorization', req.headers.authorization)
        const request = new Request('http://localhost/api/documents', { method: req.method, headers, body })
        const response = await handleDocumentsRequest(request, env)
        res.statusCode = response.status
        res.setHeader('Content-Type', 'application/json')
        res.end(await response.text())
      })
    },
  }
}

/** Dev: GET /api/health, same code as api/health.ts on Vercel. */
function healthDevApi(env: HealthEnv): Plugin {
  return {
    name: 'health-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/health', async (req, res) => {
        const response = await handleHealth(new Request('http://localhost/api/health', { method: req.method }), env)
        res.statusCode = response.status
        res.setHeader('Content-Type', 'application/json')
        res.end(await response.text())
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // '' prefix: also load non-VITE_ variables (OLLAMA_API_KEY) for server-side use only.
  const env = loadEnv(mode, process.cwd(), '')
  // The Supabase URL and anon key are public by design (the anon key is read-only, see
  // supabase/schema.sql), but Vercel refuses to save a variable with a public framework prefix
  // when it looks like a secret. So SUPABASE_URL / SUPABASE_ANON_KEY are accepted too and copied
  // to the VITE_ names before Vite builds import.meta.env.
  for (const name of ['SUPABASE_URL', 'SUPABASE_ANON_KEY']) {
    const value = env[`VITE_${name}`] || env[name]
    if (value && !process.env[`VITE_${name}`]) process.env[`VITE_${name}`] = value
  }
  return {
    plugins: [
      react(),
      ollamaDevProxy({
        ...env,
        OLLAMA_EMBED_UPSTREAM_URL: env.OLLAMA_EMBED_UPSTREAM_URL || env.OLLAMA_BASE_URL || 'http://localhost:11434',
      }),
      documentsDevApi(env),
      healthDevApi(env),
    ],
  }
})
