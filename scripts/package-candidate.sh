#!/usr/bin/env bash
set -euo pipefail

out=${1:?output directory required}
[[ $GITHUB_REPOSITORY == CristianNichifor/romania-budget-dashboard ]]
[[ $GITHUB_REF == refs/heads/dev ]]
[[ $GITHUB_SHA =~ ^[0-9a-f]{40}$ && $GITHUB_SHA == "$(git rev-parse HEAD)" ]]
[[ $GITHUB_RUN_ID =~ ^[1-9][0-9]*$ && $GITHUB_RUN_ATTEMPT =~ ^[1-9][0-9]*$ ]]
[[ -s dist/index.html && ! -L dist ]]
if [[ -n $(find dist ! -type f ! -type d -print -quit) ]]; then
  echo "Only regular files and directories may be staged" >&2
  exit 1
fi

# Never overwrite an earlier run. The archive root is the static assets directory.
mkdir -- "$out"
tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner \
  -C dist -czf "$out/candidate.tar.gz" .
digest=$(sha256sum < "$out/candidate.tar.gz")
jq -n --arg hash "${digest%% *}" '{
  schema: 1, repository: env.GITHUB_REPOSITORY, source_ref: env.GITHUB_REF,
  commit: env.GITHUB_SHA, artifact_sha256: $hash, gate: "staging",
  run_id: env.GITHUB_RUN_ID, run_attempt: env.GITHUB_RUN_ATTEMPT
}' > "$out/candidate.json"
