// Browser + scripts: read-only Supabase client with the public anon key.
// The anon key can only SELECT documents and call match_documents (see supabase/schema.sql).
// Writes go through api/documents.ts (service role key, server-side) or lib/supabaseAdmin.ts (scripts).
import { createClient } from "@supabase/supabase-js";
import { readEnv } from "./ollama.ts";

// The browser bundle only has the VITE_ names (vite.config.ts copies SUPABASE_* into them).
// Scripts and server code also accept the plain names.
const supabaseUrl = readEnv("VITE_SUPABASE_URL") || readEnv("SUPABASE_URL");
const supabaseAnonKey = readEnv("VITE_SUPABASE_ANON_KEY") || readEnv("SUPABASE_ANON_KEY");

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export function ensureSupabaseConfigured() {
  if (!supabase) {
    throw new Error("Falta la configuración de Supabase. Revisa SUPABASE_URL y SUPABASE_ANON_KEY (o VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY).");
  }

  return supabase;
}
