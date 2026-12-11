import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const supabasePublishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "").trim();

function getSupabaseConfigError(): string | null {
  if (!supabaseUrl) return "VITE_SUPABASE_URL fehlt in deiner .env-Datei.";
  if (!supabasePublishableKey) {
    return "VITE_SUPABASE_PUBLISHABLE_KEY fehlt in deiner .env-Datei.";
  }

  if (/YOUR_PROJECT_REF|DEIN-PROJEKT/i.test(supabaseUrl)
      || /YOUR_KEY|DEIN_KEY/i.test(supabasePublishableKey)) {
    return "In deiner .env-Datei stehen noch Platzhalter. Kopiere die aktuellen Werte aus .env.example.";
  }

  if (
    !supabasePublishableKey.startsWith("sb_publishable_")
    && !supabasePublishableKey.startsWith("eyJ")
  ) {
    return "Der Supabase-Key muss ein Publishable Key (sb_publishable_…) oder ein Legacy anon Key sein.";
  }

  try {
    const url = new URL(supabaseUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return "VITE_SUPABASE_URL muss mit https:// oder http:// beginnen.";
    }
    if (url.pathname !== "/" || url.search || url.hash) {
      return "VITE_SUPABASE_URL muss die reine Projekt-URL ohne Pfad oder Zusatzparameter sein.";
    }
  } catch {
    return "VITE_SUPABASE_URL ist keine gültige URL. Bitte prüfe den Wert in deiner .env-Datei.";
  }

  return null;
}

export const supabaseConfigError = getSupabaseConfigError();
export const isSupabaseConfigured = supabaseConfigError === null;

/**
 * Browser-only Supabase client.
 * The publishable key is public by design; RLS protects every exposed table.
 * No server client, service-role key, proxy, or custom API is used.
 */
export const supabase = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl, supabasePublishableKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;
