#!/usr/bin/env bash
# Drives one real, interactive Claude Code session with chosen mods loaded, in a tmux server of its own.
# Usage: mod-session.sh <command> [args]. Set VERIFY_RUN to run two side by side; each run has its own tmux socket and session.
#   launch <mod-dir>...     start claude with only these mods, wait for the prompt
#   doctor                  read-only: is this run's session worth driving?
#   ask <text>              type a prompt, check it is in the prompt box, send it
#   key <tmux-key>...       press keys, e.g. key C-x Tab
#   click <text>            left-click the first place <text> is on screen; needs launch with VERIFY_FULLSCREEN=1
#   wait <regex> [seconds]  wait until the screen matches (default 60 s); exit 1 on timeout
#   screen                  print the screen
#   capture <name>          save the screen as <name>.txt and, with color codes, <name>.ansi
#   prompts                 list the prompts the session recorded, and who sent each: a person or a plugin
#   stop                    end this run's session; the evidence stays
set -euo pipefail

RUN=${VERIFY_RUN:-default}
OUT=${VERIFY_OUT:-/tmp/claude-mod-ity-verify}/$RUN
SOCK=verify-mods-$RUN
# An already trusted folder, so no trust prompt appears. Not a repo: the session has nothing to edit.
CWD=${VERIFY_CWD:-/tmp}
t() { tmux -L "$SOCK" "$@"; }
# The prompt box puts a no-break space after the arrow; patterns are written with a plain one.
screen() { t capture-pane -p -t claude | sed 's/\xc2\xa0/ /g'; }
# A here-string, not a pipe: under pipefail, grep -q closing the pipe early would read as no match.
shows() { grep -q "$@" <<< "$(screen)"; }
alive() { t has-session -t claude 2>/dev/null; }
die() { echo "mod-session: $*" >&2; exit 1; }

wait_for() {
  local end=$((SECONDS + ${2:-60}))
  while alive; do
    shows -E -- "$1" && return 0
    [ $SECONDS -lt $end ] || break
    sleep 0.5
  done
  return 1
}

cmd=${1:-}; [ $# -gt 0 ] && shift
case $cmd in
  launch)
    [ $# -gt 0 ] || die "launch needs at least one mod folder"
    alive && die "run '$RUN' is already up: stop it, or set VERIFY_RUN to another name"
    mkdir -p "$OUT"
    args=()
    for mod in "$@"; do
      mod=$(realpath "$mod")
      [ -f "$mod/.claude-plugin/plugin.json" ] || die "$mod is not a mod: no .claude-plugin/plugin.json"
      args+=(--plugin-dir "$mod")
    done
    id=$(cat /proc/sys/kernel/random/uuid)
    printf '%s\n' "$id" > "$OUT/session-id"
    realpath "$@" > "$OUT/mods"
    # No user settings and no inherited plugin folders: other hooks, or an installed copy of the same mod, would mix into the result.
    t new-session -d -s claude -x 140 -y 45 -c "$CWD" \
      env -u CLAUDE_CODE_PLUGIN_DIRS CLAUDE_CODE_NO_FLICKER="${VERIFY_FULLSCREEN:-0}" claude --setting-sources project,local --strict-mcp-config --permission-mode manual --model haiku --session-id "$id" "${args[@]}"
    wait_for '^❯|trust' 60 || die "no prompt after 60 s; see: $0 screen"
    shows 'trust' && die "Claude asks whether to trust $CWD. Ask the user to answer it once, or set VERIFY_CWD to a trusted folder."
    echo "ready: run=$RUN session=$id evidence=$OUT"
    ;;
  doctor)
    alive || die "run '$RUN' is not up"
    pid=$(t display-message -p -t claude '#{pane_pid}')
    echo "run       $RUN (tmux socket $SOCK, pid $pid, owned by $(ps -o user= -p "$pid"))"
    echo "claude    $(claude --version)"
    echo "session   $(cat "$OUT/session-id")"
    while read -r mod; do
      echo "mod       $(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print(d["name"], d["version"])' "$mod/.claude-plugin/plugin.json") from $mod"
    done < "$OUT/mods"
    shows -iE 'please run /login|not logged in|invalid api key' && die "not signed in: ask the user to run /login"
    shows '^❯' || die "no prompt on screen; see: $0 screen"
    echo "prompt    ready"
    ;;
  ask)
    alive || die "run '$RUN' is not up"
    # Claude can open a menu of its own between turns. Typed into one, the text or the Enter could change the user's settings.
    shows '^❯' || die "no prompt box on screen, nothing typed; see: $0 screen"
    t send-keys -t claude -l -- "$*"
    head=$(printf %s "$*" | cut -c1-40)
    for _ in 1 2 3 4 5 6; do sleep 0.5; shows -F -- "❯ $head" && break; done
    shows -F -- "❯ $head" || die "the text is not in the prompt box, so Enter was not pressed; see: $0 screen"
    t send-keys -t claude Enter
    ;;
  key)     alive || die "run '$RUN' is not up"; for k in "$@"; do t send-keys -t claude "$k"; sleep 0.3; done ;;
  click)
    alive || die "run '$RUN' is not up"
    [ "$(t display-message -p -t claude '#{mouse_any_flag}')" = 1 ] || die "this session takes no mouse: launch it with VERIFY_FULLSCREEN=1"
    at=$(screen | python3 -c '
import sys, unicodedata
for y, line in enumerate(sys.stdin, 1):
    i = line.find(sys.argv[1])
    if i >= 0:
        print(1 + sum(2 if unicodedata.east_asian_width(c) in "WF" else 1 for c in line[:i]), y)
        break' "$1")
    [ -n "$at" ] || die "not on screen: $1"
    read -r x y <<< "$at"
    # One press and one release at that cell, as a terminal reports them (SGR).
    for end in M m; do t send-keys -t claude -l -- "$(printf '\033[<0;%d;%d%s' "$x" "$y" "$end")"; done
    ;;
  wait)    wait_for "$1" "${2:-60}" || { echo "mod-session: not on screen after ${2:-60} s: $1" >&2; screen >&2; exit 1; } ;;
  screen)  screen ;;
  capture) screen > "$OUT/$1.txt"; t capture-pane -p -e -t claude > "$OUT/$1.ansi"; echo "$OUT/$1.txt" ;;
  prompts)
    file=$(find "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects" -maxdepth 2 -name "$(cat "$OUT/session-id").jsonl" | head -1)
    [ -n "$file" ] || die "no transcript yet for $(cat "$OUT/session-id")"
    python3 -c '
import json, sys
for line in open(sys.argv[1]):
    d = json.loads(line)
    c = (d.get("message") or {}).get("content")
    if d.get("type") == "user" and not d.get("isMeta") and isinstance(c, str):
        o = d.get("origin") or {}
        print((o.get("kind", "?") + ":" + o["name"]) if "name" in o else o.get("kind", "?"), "|", c[:200])' "$file" | tee "$OUT/prompts.txt"
    ;;
  stop)
    alive && t kill-server
    rm -f "${TMUX_TMPDIR:-/tmp}/tmux-$(id -u)/$SOCK"
    echo "stopped run=$RUN; evidence kept in $OUT"
    ;;
  *) sed -n '2,13p' "$0"; exit 64 ;;
esac
