#!/usr/bin/env bash
# Tests for task-launch with a fake claude. Private tmux server dir, temp checkouts, no Claude account, no network.
# Usage: mods/github-panel/scripts/tests/run.sh
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
LAUNCH="$HERE/../task-launch"
WORK=$(mktemp -d)
export TMUX_TMPDIR="$WORK/tmux" TASK_ROOTS="$WORK/home" TASK_PINS="$WORK/pins.tsv" FAKE_OUT="$WORK/fake.out"
export PATH="$HERE/fake-bin:$WORK/nogh:$PATH" CLAUDE_CODE_FAKE_PARENT=1
mkdir -p "$TMUX_TMPDIR" "$WORK/nogh"
printf '#!/bin/sh\nexit 1\n' > "$WORK/nogh/gh"; chmod +x "$WORK/nogh/gh"   # rename lookups find nothing, offline
unset TMUX
cleanup() { for s in "$TMUX_TMPDIR"/tmux-*/*; do tmux -S "$s" kill-server 2>/dev/null; done; rm -rf "$WORK"; }
trap cleanup EXIT
pass=0; fail=0
ok()  { echo "  ok   $1"; pass=$((pass + 1)); }
bad() { echo "  FAIL $1: $OUT"; fail=$((fail + 1)); }
clone() { mkdir -p "$1" && git -C "$1" init -q && git -C "$1" remote add origin "$2"; }
run() { OUT=$("$LAUNCH" "$@" 2>&1); RC=$?; }
field() { python3 -c 'import json,sys; print(json.loads(sys.argv[1]).get(sys.argv[2], ""))' "$OUT" "$1" 2>/dev/null; }
expect() { [ "$RC" = "$2" ] && [ "$(field reason)" = "$3" ] && ok "$1" || bad "$1"; }

clone "$WORK/home/Projects/sandbox" git@github.com:acme/Sandbox.git
clone "$WORK/home/a/twin" https://github.com/acme/twin.git
clone "$WORK/home/b/twin" git@github.com:acme/twin.git
mkdir -p "$WORK/home/Projects/sandbox/.worktrees/x" && echo "gitdir: elsewhere" > "$WORK/home/Projects/sandbox/.worktrees/x/.git"

run 'acme/sandbox; rm -rf /' issue 1;  expect "shell text in the repo is refused" 0 bad_args
run acme/sandbox issue 0;              expect "number 0 is refused" 0 bad_args
run acme/sandbox issue '1 2';          expect "a number with a space is refused" 0 bad_args
run acme/sandbox epic 1;               expect "an unknown kind is refused" 0 bad_args
run acme/missing issue 1;              expect "a repo with no clone is refused" 0 no_checkout
run acme/twin pr 4;                    expect "two clones of one remote are refused" 0 ambiguous_checkout
clone "$WORK/home/Projects/sandbox/inner" git@github.com:acme/inner.git
run --dry-run acme/inner issue 3
[ "$RC" = 0 ] && [ "$(field checkout)" = "$WORK/home/Projects/sandbox/inner" ] && ok "a checkout nested inside another is found" || bad "nested checkout"

printf 'acme/twin\t%s\n' "$WORK/home/b/twin" > "$TASK_PINS"
run --dry-run acme/twin pr 4
[ "$RC" = 0 ] && [ "$(field checkout)" = "$WORK/home/b/twin" ] && ok "a pin picks between two clones" || bad "a pin picks between two clones"
[ ! -e "$FAKE_OUT" ] && ok "a dry run starts nothing" || bad "a dry run starts nothing"

# The launch itself, from a shell that exits right away: the session has to outlive its caller.
OUT=$(bash -c '"$0" acme/sandbox issue 12' "$LAUNCH" 2>&1); RC=$?
[ "$RC" = 0 ] && [ "$(field ok)" = True ] && ok "launch reports ok (remote matched case-insensitively)" || bad "launch reports ok"
[ "$(field checkout)" = "$WORK/home/Projects/sandbox" ] && ok "it picked the primary checkout, not the worktree" || bad "checkout"
sleep 1
tmux -L gh-task has-session -t "=$(field session)" 2>/dev/null && ok "the session outlives the calling shell" || bad "session survives"
[ "$(sed -n 1p "$FAKE_OUT")" = "$WORK/home/Projects/sandbox" ] && ok "claude ran in the checkout" || bad "claude cwd"
[ "$(sed -n 2p "$FAKE_OUT")" = 1 ] && ok "the whole instruction is one argv" || bad "one argv"
grep -q 'big-next-job skill in Run mode on this GitHub issue: https://github.com/acme/sandbox/issues/12' "$FAKE_OUT" && ok "the prompt names the skill and the item URL" || bad "prompt"
[ "$(tail -n 1 "$FAKE_OUT")" = 0 ] && ok "CLAUDE* is scrubbed from the session's environment" || bad "env scrub"
run acme/sandbox issue 12;             expect "a second press while it runs is refused" 0 already_running

echo "$pass passed, $fail failed"
[ "$fail" = 0 ]
