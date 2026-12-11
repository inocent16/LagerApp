/**
 * LagerApp's public Supabase project configuration.
 *
 * Publishable keys are intended for browser clients. Never place a Supabase
 * secret or service-role key in a VITE_ variable or in this file.
 */
export const DEFAULT_SUPABASE_CONFIG = {
  url: "https://aknjbehvsmpxhlxrpkvm.supabase.co",
  publishableKey: "sb_publishable_y93WxYx-D57dVfjx46e3pQ_-lG66ttE",
} as const;

const TEMPLATE_VALUE = /YOUR_PROJECT_REF|YOUR_SUPABASE_URL|YOUR_KEY|YOUR_SUPABASE_ANON_KEY|DEIN-PROJEKT|DEIN_KEY/i;

function isLegacyAnonKey(key: string): boolean {
  const parts = key.split(".");
  if (parts.length !== 3) return false;

  try {
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const paddedPayload = payload.padEnd(Math.ceil(payload.length / 4) * 4, "=");
    const claims = JSON.parse(atob(paddedPayload)) as { role?: unknown };
    return claims.role === "anon";
  } catch {
    return false;
  }
}

function getConfigError(urlValue: string, key: string): string | null {
  if (!urlValue) return "VITE_SUPABASE_URL fehlt. Entferne unvollständige Supabase-Einträge aus deiner .env-Datei.";
  if (!key) return "VITE_SUPABASE_PUBLISHABLE_KEY fehlt. Entferne unvollständige Supabase-Einträge aus deiner .env-Datei.";

  if (!key.startsWith("sb_publishable_") && !isLegacyAnonKey(key)) {
    return "Der Supabase-Key muss ein Publishable Key (sb_publishable_…) oder ein Legacy anon Key sein. Secret- und Service-Role-Keys sind im Frontend nicht erlaubt.";
  }

  try {
    const url = new URL(urlValue);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname) {
      return "VITE_SUPABASE_URL muss eine gültige HTTPS-Projekt-URL sein.";
    }
    if (url.pathname !== "/" || url.search || url.hash) {
      return "VITE_SUPABASE_URL muss die reine Projekt-URL ohne Pfad oder Zusatzparameter sein.";
    }
  } catch {
    return "VITE_SUPABASE_URL ist keine gültige URL. Bitte prüfe den Wert in deiner .env-Datei.";
  }

  return null;
}

export function resolveSupabaseConfig(
  urlInput?: string,
  keyInput?: string,
): {
  url: string;
  publishableKey: string;
  source: "default" | "environment";
  error: string | null;
} {
  const envUrl = (urlInput ?? "").trim();
  const envKey = (keyInput ?? "").trim();
  const hasTemplateValues = TEMPLATE_VALUE.test(envUrl) || TEMPLATE_VALUE.test(envKey);

  // The standard LagerApp connection is built in. This also protects users
  // from stale placeholder values left in older local .env files.
  const useDefaultConfig = (!envUrl && !envKey) || hasTemplateValues;
  const url = useDefaultConfig ? DEFAULT_SUPABASE_CONFIG.url : envUrl;
  const publishableKey = useDefaultConfig
    ? DEFAULT_SUPABASE_CONFIG.publishableKey
    : envKey;

  return {
    url,
    publishableKey,
    source: useDefaultConfig ? "default" : "environment",
    error: getConfigError(url, publishableKey),
  };
}
