// Exercise the packaged UI on a random local origin without contacting a BFF.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { preview } from "vite";

const dir = process.argv[2];
const archive = join(dir, "candidate.tar.gz");
const record = JSON.parse(readFileSync(join(dir, "candidate.json"), "utf8"));
assert.equal(
  createHash("sha256").update(readFileSync(archive)).digest("hex"),
  record.artifact_sha256
);

const root = mkdtempSync(join(tmpdir(), "dashboard-"));
let server;
let browser;
try {
  execFileSync("tar", ["-xzf", archive, "-C", root]);
  server = await preview({
    configFile: false,
    build: { outDir: root },
    preview: { host: "127.0.0.1", port: 0, strictPort: true },
  });
  const origin = server.resolvedUrls.local[0];
  browser = await chromium.launch();
  const page = await browser.newPage();
  const unexpected = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(origin).origin) {
      unexpected.push(url.origin);
      return route.abort();
    }
    if (url.pathname.startsWith("/api/")) {
      return route.fulfill({ status: 503, body: "Offline smoke test" });
    }
    return route.continue();
  });
  const request = page.waitForRequest(
    (req) => new URL(req.url()).pathname === "/api/budget/summary",
    { timeout: 15000 }
  );
  await page.goto(new URL("/ro/bilantul-national/", origin).href);
  assert.equal(new URL((await request).url()).origin, new URL(origin).origin);
  assert.deepEqual(unexpected, []);
} finally {
  await browser?.close();
  await server?.close();
  rmSync(root, { recursive: true, force: true });
}
