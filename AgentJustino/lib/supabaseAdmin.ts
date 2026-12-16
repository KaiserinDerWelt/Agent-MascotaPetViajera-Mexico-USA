// Server-side only: Supabase client with the service role key, which bypasses RLS.
// Used by api/documents.ts and the maintenance scripts. Never import this from src/:
// SUPABASE_SERVICE_ROLE_KEY must never reach the browser bundle.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type AdminEnv = {
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
};

export function createAdminClient(env: AdminEnv = process.env): SupabaseClient {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();

  if (!url || !serviceKey) {
    throw new Error("Faltan VITE_SUPABASE_URL y/o SUPABASE_SERVICE_ROLE_KEY (solo servidor y scripts).");
  }

  return createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}
