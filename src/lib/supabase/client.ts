import { createBrowserClient } from "@supabase/ssr";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

// The SSR render must never create a browser-storage client. The module is
// evaluated again in the browser, where the persistent Supabase client lives.
export const supabase = typeof window !== "undefined" && url && key
  ? createBrowserClient(url, key)
  : null;

export const hasSupabaseConfig = Boolean(url && key);
