#!/usr/bin/env bash
# Validate, test, and type-check every mod, and run any scripts/tests/run.sh it bundles. tsc runs only where the engine has written .claude-plugin/types/.
# Each mod commits its tsconfig.json: Claude Code writes one into a mod that lacks it the first time a session loads it,
# and the verify-mods harness reads that write as the mod changing after launch.
set -uo pipefail
cd "$(dirname "$0")/.."
rc=0
for mod in mods/*/ themes/*/; do
  echo "== $mod"
  # Skipped until it works on Claude Code 2.1.323+: https://github.com/z0rd0n88/claude-mod-ity/issues/10
  if [ "$mod" = "mods/mod-divider/" ]; then echo "skipped: see issue #10"; continue; fi
  claude plugin validate "$mod" || rc=1
  claude plugin test "$mod" || rc=1
  # a mod's bundled scripts carry their own tests (github-panel's Task launcher needs tmux and git)
  if [ -f "$mod/scripts/tests/run.sh" ]; then bash "$mod/scripts/tests/run.sh" || rc=1; fi
  if [ ! -f "$mod/tsconfig.json" ]; then
    echo "missing ${mod}tsconfig.json: commit one that extends ./.claude-plugin/types/tsconfig.json"; rc=1
  elif [ -d "$mod/.claude-plugin/types" ]; then
    npx -y -p typescript tsc -p "$mod" || rc=1
  else
    echo "tsc skipped: no .claude-plugin/types (load the mod in a session once)"
  fi
done
exit $rc
