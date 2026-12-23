#!/usr/bin/env bash
# Drives one real, interactive Claude Code session with chosen mods loaded, in a tmux server of its own.
# Usage: mod-session.sh <command> [args]. Set VERIFY_RUN to run two side by side; each run has its own tmux socket and session.
#   launch <mod-dir>...     start claude with only these mods, wait for the prompt
#   doctor                  read-only: is this run's session worth driving? Also saved as doctor.txt
#   ask <text>              type a prompt into the empty prompt box, check it is there, send it
#   key <tmux-key>...       press keys, e.g. key C-x Tab
#   click <text>            left-click the first place <text> is on screen; needs launch with VERIFY_FULLSCREEN=1
#   wait <regex> [seconds]  wait until the screen matches (default 60 s); exit 1 on timeout or if claude exited
#   screen                  print the screen
#   capture <name>          save the screen as <name>.txt and, with color codes, <name>.ansi
#   prompts                 list the prompts the session recorded, and who sent each: a person or a plugin
#   stop                    end this run's session; the evidence stays
set -euo pipefail
umask 077

die() { echo "mod-session: $*" >&2; exit 1; }
cmd=${1:-}; [ $# -gt 0 ] && shift
case $cmd in launch|doctor|ask|key|click|wait|screen|capture|prompts|stop) ;; *) sed -n '2,13p' "$0"; exit 64 ;; esac

RUN=${VERIFY_RUN:-default}
[[ $RUN =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || die "VERIFY_RUN must be letters, digits, '.', '_' or '-': $RUN"
# Under HOME, not /tmp: Claude reads CLAUDE.md from every folder above the session's, and anyone can write one into /tmp.
ROOT=${VERIFY_OUT:-${XDG_STATE_HOME:-$HOME/.local/state}/claude-mod-ity-verify}
OUT=$ROOT/$RUN
SOCK=verify-mods-$RUN
t() { tmux -L "$SOCK" "$@"; }
# The prompt box puts a no-break space after the arrow; patterns are written with a plain one.
screen() { t capture-pane -p -t claude | sed 's/\xc2\xa0/ /g'; }
# A here-string, not a pipe: under pipefail, grep -q closing the pipe early would read as no match.
shows() { grep -q "$@" <<< "$(screen)"; }
# The prompt box is what sits between the last two rules at the bottom. A sent prompt is redrawn as `❯ text` in the
# history above, so a match anywhere on screen says nothing about the box. Prints the box with all whitespace removed;
# prints nothing when there is no box, as when a menu has replaced it. An empty box shows a dim suggestion
# (`Try "fix lint errors"`), so dim text is dropped: it is a placeholder, not typed text.
box() { t capture-pane -p -e -t claude | python3 -c '
import re, sys
sgr = re.compile(r"\x1b\[[0-9;]*m")
lines = sys.stdin.read().split("\n")
plain = [sgr.sub("", l) for l in lines]
rules = [i for i, l in enumerate(plain) if re.match(r"^─{10,}", l)]
if len(rules) >= 2 and rules[-1] - rules[-2] > 1:
    text = "".join(lines[rules[-2] + 1:rules[-1]])
    text = re.sub(r"\x1b\[2m.*?(?=\x1b\[(?:0|22)?m|$)", "", text)
    print(re.sub(r"\s", "", sgr.sub("", text)))'; }
empty_box() { [ "$(box)" = "❯" ]; }
server() { t has-session -t claude 2>/dev/null; }
# The pane stays after claude exits (remain-on-exit), so its last output can be read. Alive means claude is running.
alive() { server && [ "$(t display-message -p -t claude '#{pane_dead}')" = 0 ]; }
exited() { echo "mod-session: claude exited (status $(t display-message -p -t claude '#{pane_dead_status}')). Its last screen:" >&2; t capture-pane -p -S - -t claude | grep -v '^$' | tail -20 >&2; }

wait_for() {
  local end=$((SECONDS + $2))
  while alive; do
    "$1" && return 0
    [ $SECONDS -lt $end ] || return 1
    sleep 0.5
  done
  return 2
}
matches() { shows -E -- "$PATTERN"; }
# Every file of a mod with its hash. The engine writes .claude-plugin/types at load, so that folder is left out.
fingerprint() { find -L "$1" -type f -print0 | grep -zvF "$1/.claude-plugin/types/" | sort -z | xargs -0 -r sha256sum; }
check_above() {
  local d; d=$(dirname "$1")
  while :; do
    for f in CLAUDE.md CLAUDE.local.md .claude .mcp.json; do [ -e "$d/$f" ] && die "$d/$f would load into the session; remove it, or set XDG_RUNTIME_DIR or TMPDIR to another folder"; done
    [ "$d" = / ] && return 0; d=$(dirname "$d")
  done
}
seconds() { [[ ${1:-60} =~ ^[0-9]+$ ]] || die "seconds must be a whole number: $1"; echo "${1:-60}"; }

[ -L "$ROOT" ] && die "$ROOT is a symlink; refusing to write evidence there"
mkdir -p "$ROOT"
[ "$(stat -c %u "$ROOT")" = "$(id -u)" ] || die "$ROOT belongs to another user; set VERIFY_OUT"
chmod 700 "$ROOT"

case $cmd in
  launch)
    [ $# -gt 0 ] || die "launch needs at least one mod folder"
    server && die "run '$RUN' is already up: stop it, or set VERIFY_RUN to another name"
    args=() mods=()
    for mod in "$@"; do
      mod=$(realpath "$mod")
      [ -f "$mod/.claude-plugin/plugin.json" ] || die "$mod is not a mod: no .claude-plugin/plugin.json"
      args+=(--plugin-dir "$mod"); mods+=("$mod")
    done
    # Last run's files must not pass for this run's evidence, so they move aside rather than mix.
    [ -e "$OUT" ] && mv -T "$OUT" "$OUT.$(date +%s%N)"
    mkdir -p "$OUT"
    # The session's working folder: private, and outside HOME, whose ~/.claude/CLAUDE.md Claude would read as the
    # instructions of a parent folder. Claude reads CLAUDE.md and .claude/ from every folder above it. XDG_RUNTIME_DIR
    # (/run/user/<uid>) has only root-owned folders above it; anyone can write into /tmp, so launch refuses when one of
    # them sits above the folder, and checks again once the session is up.
    WORK=$(realpath "$(mktemp -d "${XDG_RUNTIME_DIR:-${TMPDIR:-/tmp}}/claude-mod-ity-work.XXXXXX")")
    printf '%s\n' "$WORK" > "$OUT/work-dir"
    check_above "$WORK"
    id=$(cat /proc/sys/kernel/random/uuid)
    printf '%s\n' "$id" > "$OUT/session-id"
    printf '%s\n' "${mods[@]}" > "$OUT/mods"
    for mod in "${mods[@]}"; do fingerprint "$mod"; done > "$OUT/mod-files"
    claude --version > "$OUT/claude-version"
    # The session gets only the names in allow. The caller's tokens, its session ids and Claude Desktop's socket would
    # otherwise reach it. They are dropped by name with env -u, not passed with env -i, so a token never sits in a process's
    # arguments, which other users can read. github-panel runs gh, which may sign in with GH_TOKEN; nothing else gets it.
    # No user settings either, so the user's hooks and installed plugins stay out of the result.
    allow=" HOME PATH LANG CLAUDE_CONFIG_DIR TMUX_TMPDIR "
    # Only for this checkout's own github-panel, loaded alone: a mod's name is the mod's own data, and any other mod
    # in the session could read the token.
    gh_panel=$(realpath "$(dirname "$0")/../../../../mods/github-panel")
    if [ ${#mods[@]} = 1 ] && [ "${mods[0]}" = "$gh_panel" ] && [ -n "${GH_TOKEN:-}" ]; then
      allow+="GH_TOKEN "; echo "GH_TOKEN passed to the session for $gh_panel"
    fi
    # env -u takes names, never values. Read from env -0, so names that are not shell names are dropped too.
    drop=()
    while IFS= read -r -d '' kv; do n=${kv%%=*}; [[ $allow == *" $n "* ]] || drop+=(-u "$n"); done < <(env -0)
    env "${drop[@]}" USER="$(id -un)" LANG="${LANG:-C.UTF-8}" CLAUDE_CODE_NO_FLICKER="${VERIFY_FULLSCREEN:-0}" \
      tmux -L "$SOCK" start-server \; set -g remain-on-exit on \; new-session -d -s claude -x 140 -y 45 -c "$WORK" \
        claude --setting-sources project,local --strict-mcp-config --permission-mode manual --model haiku --session-id "$id" "${args[@]}"
    trusty() { empty_box || shows -E 'Quick safety check|trust this folder'; }
    rc=0; wait_for trusty 60 || rc=$?
    [ $rc = 2 ] && { exited; t kill-server; exit 1; }
    [ $rc = 1 ] && { screen >&2; t kill-server; die "no prompt box after 60 s; the screen is above"; }
    shows -E 'Quick safety check|trust this folder' && { t kill-server; die "Claude asks whether to trust $WORK. Ask the user to answer it once in a terminal."; }
    ( check_above "$WORK" ) || { t kill-server; exit 1; }
    echo "ready: run=$RUN session=$id evidence=$OUT"
    ;;
  doctor)
    server || die "run '$RUN' is not up"
    {
      alive || { exited; exit 1; }
      pid=$(t display-message -p -t claude '#{pane_pid}')
      echo "run       $RUN (tmux socket $SOCK, pid $pid, owned by $(ps -o user= -p "$pid"))"
      echo "claude    $(cat "$OUT/claude-version") (recorded at launch)"
      args=$(tr '\0' '\n' < "/proc/$pid/cmdline")
      grep -qxF "$(cat "$OUT/session-id")" <<< "$args" || die "the live session is not the one recorded in $OUT/session-id"
      echo "session   $(cat "$OUT/session-id")"
      # A file added, edited, replaced or removed after launch is code the version below does not describe.
      changed=$(diff <(while read -r mod; do fingerprint "$mod"; done < "$OUT/mods") "$OUT/mod-files" | grep '^[<>]' | head -3 | cut -c69-) || true
      [ -z "$changed" ] || die "a mod changed after launch:$(printf ' %s' $changed); stop and launch again"
      while read -r mod; do
        m=$(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print(d["name"], d["version"])' "$mod/.claude-plugin/plugin.json") || die "cannot read $mod/.claude-plugin/plugin.json"
        grep -qxF "$mod" <<< "$args" || die "the session was not started with $mod"
        echo "mod       $m from $mod"
      done < "$OUT/mods"
      shows -iE 'please run /login|not logged in|invalid api key' && die "a sign-in error is on screen: ask the user to run /login"
      empty_box || die "no empty prompt box on screen; see: $0 screen"
      echo "prompt    ready"
    } 2>&1 | tee "$OUT/doctor.txt"
    ;;
  ask)
    alive || die "run '$RUN' is not running"
    # Claude can open a menu of its own between turns. Typed into one, the text or the Enter could change the user's settings.
    empty_box || die "no empty prompt box on screen, nothing typed; see: $0 screen"
    t send-keys -t claude -l -- "$*"
    want="❯$(tr -d '[:space:]' <<< "$*")"
    for _ in 1 2 3 4 5 6; do sleep 0.5; [ "$(box)" = "$want" ] && break; done
    [ "$(box)" = "$want" ] || die "the prompt box does not hold exactly that text, so Enter was not pressed; see: $0 screen"
    t send-keys -t claude Enter
    ;;
  key)     alive || die "run '$RUN' is not running"; for k in "$@"; do t send-keys -t claude "$k"; sleep 0.3; done ;;
  click)
    alive || die "run '$RUN' is not running"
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
  wait)
    server || die "run '$RUN' is not up"
    PATTERN=$1; s=$(seconds "${2:-60}")
    rc=0; wait_for matches "$s" || rc=$?
    [ $rc = 2 ] && { exited; exit 1; }
    [ $rc = 1 ] && { echo "mod-session: not on screen after $s s: $PATTERN" >&2; screen >&2; exit 1; }
    exit 0
    ;;
  screen)  server || die "run '$RUN' is not up"; screen ;;
  capture)
    [[ ${1:-} =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || die "capture needs a name of letters, digits, '.', '_' or '-'"
    server || die "run '$RUN' is not up"
    # Written beside the target and renamed, so a failed capture never leaves a half file under the evidence name.
    # Separate statements: on the left of && a failure would not stop the script, and the empty file would be renamed.
    t capture-pane -p -t claude > "$OUT/.$1.raw"
    t capture-pane -p -e -t claude > "$OUT/.$1.ansi"
    sed 's/\xc2\xa0/ /g' "$OUT/.$1.raw" > "$OUT/.$1.txt"; rm "$OUT/.$1.raw"
    mv "$OUT/.$1.txt" "$OUT/$1.txt"; mv "$OUT/.$1.ansi" "$OUT/$1.ansi"; echo "$OUT/$1.txt"
    ;;
  prompts)
    id=$(cat "$OUT/session-id")
    [[ $id =~ ^[0-9a-f-]{36}$ ]] || die "$OUT/session-id is not a session id"
    file=$(find "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects" -maxdepth 2 -name "$id.jsonl" 2>/dev/null | head -1 || true)
    [ -n "$file" ] || die "no transcript yet for $id"
    python3 -c '
import json, sys
print("session", sys.argv[2], "transcript", sys.argv[1])
for line in open(sys.argv[1]):
    try:
        d = json.loads(line)
    except ValueError:
        continue
    c = (d.get("message") or {}).get("content")
    if d.get("type") == "user" and not d.get("isMeta") and isinstance(c, str):
        o = d.get("origin") or {}
        who = (o.get("kind", "?") + ":" + o["name"]) if "name" in o else o.get("kind", "?")
        # Escaped, so a typed newline cannot start a line that reads like another sender.
        print(who, "|", json.dumps(c[:200], ensure_ascii=False)[1:-1])' "$file" "$id" > "$OUT/.prompts.txt"
    mv "$OUT/.prompts.txt" "$OUT/prompts.txt"; cat "$OUT/prompts.txt"
    ;;
  stop)
    server && t kill-server
    rm -f "${TMUX_TMPDIR:-/tmp}/tmux-$(id -u)/$SOCK"
    echo "stopped run=$RUN; evidence kept in $OUT"
    ;;
esac
