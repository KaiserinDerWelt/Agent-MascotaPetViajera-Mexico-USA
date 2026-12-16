// Browser + scripts: read-only Supabase client with the public anon key.
// The anon key can only SELECT documents and call match_documents (see supabase/schema.sql).
// Writes go through api/documents.ts (service role key, server-side) or lib/supabaseAdmin.ts (scripts).
import { createClient } from "@supabase/supabase-js";
import { readEnv } from "./ollama.ts";

const supabaseUrl = readEnv("VITE_SUPABASE_URL");
const supabaseAnonKey = readEnv("VITE_SUPABASE_ANON_KEY");

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export function ensureSupabaseConfigured() {
  if (!supabase) {
    throw new Error("Falta la configuración de Supabase. Revisa VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.");
  }

  return supabase;
}
