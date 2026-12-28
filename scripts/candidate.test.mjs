import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

test("package only the checked-out dev SHA and bind the exact payload", (t) => {
  const root = mkdtempSync(join(tmpdir(), "dashboard-package-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const out = join(root, "candidate");
  const env = {
    ...process.env,
    GITHUB_SHA: execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim(),
    GIT_DIR: execFileSync("git", ["rev-parse", "--absolute-git-dir"], {
      encoding: "utf8",
    }).trim(),
    GITHUB_REPOSITORY: "CristianNichifor/romania-budget-dashboard",
    GITHUB_REF: "refs/heads/dev",
    GITHUB_RUN_ID: "123",
    GITHUB_RUN_ATTEMPT: "1",
  };
  const pack = (override = {}) =>
    spawnSync("bash", [resolve("scripts/package-candidate.sh"), out], {
      cwd: root,
      env: { ...env, ...override },
    }).status;

  mkdirSync(join(root, "dist"));
  writeFileSync(join(root, "dist/index.html"), "fixture");
  for (const invalid of [
    { GITHUB_REF: "refs/tags/dev" },
    { GITHUB_REF: "refs/heads/main" },
    { GITHUB_SHA: "0".repeat(40) },
    { GITHUB_REPOSITORY: "other/romania-budget-dashboard" },
    { GITHUB_RUN_ATTEMPT: "0" },
    { GITHUB_RUN_ID: "1.5" },
  ])
    assert.notEqual(pack(invalid), 0);
  const link = join(root, "dist/link");
  symlinkSync("index.html", link);
  assert.notEqual(pack(), 0);
  rmSync(link);

  assert.equal(pack(), 0);
  assert.notEqual(pack(), 0);
  const file = join(out, "candidate.tar.gz");
  assert.equal(
    execFileSync("tar", ["-xOzf", file, "./index.html"], { encoding: "utf8" }),
    "fixture"
  );
  assert.deepEqual(
    JSON.parse(readFileSync(join(out, "candidate.json"), "utf8")),
    {
      schema: 1,
      repository: env.GITHUB_REPOSITORY,
      source_ref: env.GITHUB_REF,
      commit: env.GITHUB_SHA,
      artifact_sha256: createHash("sha256")
        .update(readFileSync(file))
        .digest("hex"),
      gate: "staging",
      run_id: "123",
      run_attempt: "1",
    }
  );
});
