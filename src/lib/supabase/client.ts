import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { resolveSupabaseConfig } from "./config";

const config = resolveSupabaseConfig(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);

export const supabaseConfigError = config.error;
export const isSupabaseConfigured = supabaseConfigError === null;

/**
 * Browser-only Supabase client.
 * The publishable key is public by design; RLS protects every exposed table.
 * No server client, service-role key, proxy, or custom API is used.
 */
export const supabase = isSupabaseConfigured
  ? createClient<Database>(config.url, config.publishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;
