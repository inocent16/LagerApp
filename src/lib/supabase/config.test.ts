import { describe, expect, it } from "vitest";
import {
  DEFAULT_SUPABASE_CONFIG,
  resolveSupabaseConfig,
} from "./config";

function makeJwt(role: string): string {
  const payload = btoa(JSON.stringify({ role }))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `header.${payload}.signature`;
}

describe("resolveSupabaseConfig", () => {
  it("uses the built-in LagerApp project when no .env values are present", () => {
    const result = resolveSupabaseConfig();

    expect(result.source).toBe("default");
    expect(result.url).toBe(DEFAULT_SUPABASE_CONFIG.url);
    expect(result.publishableKey).toBe(DEFAULT_SUPABASE_CONFIG.publishableKey);
    expect(result.error).toBeNull();
  });

  it("ignores stale template placeholders and falls back to LagerApp defaults", () => {
    const result = resolveSupabaseConfig(
      "https://DEIN-PROJEKT.supabase.co",
      "sb_publishable_DEIN_KEY",
    );

    expect(result.source).toBe("default");
    expect(result.url).toBe(DEFAULT_SUPABASE_CONFIG.url);
    expect(result.publishableKey).toBe(DEFAULT_SUPABASE_CONFIG.publishableKey);
    expect(result.error).toBeNull();
  });

  it("uses a complete valid environment override", () => {
    const result = resolveSupabaseConfig(
      "https://other-project.supabase.co",
      "sb_publishable_custom-key",
    );

    expect(result.source).toBe("environment");
    expect(result.url).toBe("https://other-project.supabase.co");
    expect(result.publishableKey).toBe("sb_publishable_custom-key");
    expect(result.error).toBeNull();
  });

  it("accepts a legacy anon JWT but rejects a service-role JWT", () => {
    expect(
      resolveSupabaseConfig("https://other-project.supabase.co", makeJwt("anon")).error,
    ).toBeNull();

    expect(
      resolveSupabaseConfig(
        "https://other-project.supabase.co",
        makeJwt("service_role"),
      ).error,
    ).toMatch(/Secret- und Service-Role-Keys/);
  });

  it("rejects Supabase secret keys", () => {
    const result = resolveSupabaseConfig(
      "https://other-project.supabase.co",
      "sb_secret_do-not-use-in-browser",
    );

    expect(result.error).toMatch(/Secret- und Service-Role-Keys/);
  });

  it("reports incomplete custom configuration", () => {
    const result = resolveSupabaseConfig(
      "https://other-project.supabase.co",
      "",
    );

    expect(result.error).toMatch(/PUBLISHABLE_KEY fehlt/);
  });
});
