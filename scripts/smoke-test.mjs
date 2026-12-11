import { spawn } from "node:child_process";

const host = "127.0.0.1";
const port = 4311;
const url = `http://${host}:${port}/`;
const env = { ...process.env };
delete env.VITE_SUPABASE_URL;
delete env.VITE_SUPABASE_PUBLISHABLE_KEY;
delete env.VITE_SUPABASE_ANON_KEY;

const server = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "--host", host, "--port", String(port), "--strictPort"],
  { env, stdio: ["ignore", "pipe", "pipe"] },
);

let logs = "";
server.stdout.on("data", (chunk) => { logs += chunk.toString(); });
server.stderr.on("data", (chunk) => { logs += chunk.toString(); });

try {
  const deadline = Date.now() + 25_000;
  let response = null;
  let lastError = null;

  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`Vite exited with code ${server.exitCode}.\n${logs}`);
    }

    try {
      response = await fetch(url);
      if (response.status >= 500) {
        const body = await response.text();
        throw new Error(`App returned HTTP ${response.status}.\n${body}\n${logs}`);
      }
      if (response.ok) break;
      lastError = new Error(`App returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
      if (error instanceof Error && error.message.startsWith("App returned HTTP 5")) throw error;
    }

    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  if (!response?.ok) {
    throw new Error(`App did not become ready: ${lastError?.message ?? "timeout"}\n${logs}`);
  }

  const contentType = response.headers.get("content-type") ?? "";
  const html = await response.text();
  if (!contentType.includes("text/html") || !html.includes("Fast startklar.")) {
    throw new Error(`Unexpected app response. Content-Type: ${contentType}\n${html.slice(0, 1200)}\n${logs}`);
  }

  process.stdout.write("HTTP smoke test passed: LagerApp renders its setup screen.\n");
} finally {
  server.kill("SIGTERM");
}
