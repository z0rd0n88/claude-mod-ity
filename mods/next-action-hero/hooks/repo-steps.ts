// Steps read from the repo's own state, for a reply that offers no choices. Plain functions only: the $ calls are in register.tsx.

import type { RepoWork } from '../types'

export const IDLE: RepoWork = { edited: [], tests: 'none', pushed: false }

// Past this many files a turn is a bulk change, and the check stays the same: is any of them uncommitted?
const MAX_EDITED = 200

export const STEPS = {
  fix: 'Fix the failing tests',
  commit: 'Commit these changes',
  pr: 'Open a pull request',
} as const

export type RepoStep = (typeof STEPS)[keyof typeof STEPS]

/** Why each step was shown, for the band's why line. Not Claude's words, so the band never quotes them as such. */
export const STEP_WHY: Record<RepoStep, string> = {
  [STEPS.fix]: 'the last test run this turn failed',
  [STEPS.commit]: 'files this turn edited are not committed',
  [STEPS.pr]: 'this turn pushed a branch that has no pull request',
}

// A command that runs a test suite. Checked against each command of a Bash call, so `cd x && npm test` counts.
const TEST = new RegExp(
  [
    /^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?test\b/,
    /^(?:npx\s+|pnpm\s+(?:exec|dlx)\s+|bunx\s+)?(?:jest|vitest|mocha|ava|playwright\s+test|pytest|rspec|phpunit|tox|nox)\b/,
    /^python3?\s+-m\s+(?:pytest|unittest)\b/,
    /^(?:go|cargo|dotnet|deno|swift|mix|bun)\s+test\b/,
    /^(?:\.\/)?gradlew?\s+(?:\S+\s+)*(?:\S*:)?test\b/,
    /^mvn\s+(?:\S+\s+)*test\b/,
    /^make\s+(?:test|check)\b/,
    /^claude\s+plugin\s+test\b/,
  ]
    .map(r => r.source)
    .join('|'),
)

/** The commands of a shell line, split at `&&`, `||`, `;` and `|`, each without leading `VAR=value` settings. */
function commands(line: string): string[] {
  return line
    .split(/&&|\|\||[;|\n]/)
    .map(c => c.trim().replace(/^(?:\w+=\S*\s+)+/, ''))
    .filter(Boolean)
}

export const isTestRun = (command: string): boolean => commands(command).some(c => TEST.test(c))

/** A test command piped into another (`npm test 2>&1 | tail`): without pipefail the exit code is the last command's, not the tests'. */
export function isPipedTestRun(command: string): boolean {
  if (/\bpipefail\b/.test(command)) return false
  const parts = command.split(/(&&|\|\||\|&?|[;\n])/)
  return parts.some((c, i) => i % 2 === 0 && /^\|&?$/.test(parts[i + 1] ?? '') && commands(c).some(t => TEST.test(t)))
}

/** A push that leaves a branch on the remote. A delete, a dry run and a tag push do not. */
export const isPush = (command: string): boolean =>
  commands(command).some(c => /^git\s+(?:-\S+\s+(?:\S+\s+)?)*push\b/.test(c) && !/\s(?:--delete|-d|--dry-run|-n|--tags)(?=\s|$)|\s:\S/.test(c))

/**
 * What one tool call adds to the turn's record. Tests: the last run decides, so a fix that reruns them clears the failure. A piped
 * run says nothing either way: it keeps an earlier failure and otherwise leaves the outcome unknown. A failed edit changed nothing.
 */
export function noteCall(work: RepoWork, call: { tool: string; path?: string; command?: string; failed: boolean }): RepoWork {
  if (call.path && /^(?:Edit|Write|MultiEdit|NotebookEdit)$/.test(call.tool)) {
    if (call.failed || work.edited.includes(call.path) || work.edited.length >= MAX_EDITED) return work
    return { ...work, edited: [...work.edited, call.path] }
  }
  if (call.tool !== 'Bash' || !call.command) return work
  let next = work
  if (isPipedTestRun(call.command)) next = { ...next, tests: work.tests === 'failed' ? 'failed' : 'unknown' }
  else if (isTestRun(call.command)) next = { ...next, tests: call.failed ? 'failed' : 'passed' }
  if (!call.failed && isPush(call.command)) next = { ...next, pushed: true }
  return next
}

export const hasWork = (work: RepoWork): boolean => work.tests === 'failed' || work.edited.length > 0 || work.pushed

/** An answer that closes on a question waits on the reader's own words, even when no button fits. */
export const asksBack = (answer: string): boolean => /\?[\s*_`)"”’]*$/.test(answer)

/** The edited files inside the repo at `top`, as git pathspecs relative to it. */
export function inRepo(top: string, paths: readonly string[]): string[] {
  const root = `${top.replace(/[\\/]+$/, '')}/`
  return paths.map(p => p.replace(/\\/g, '/')).filter(p => p.startsWith(root)).map(p => p.slice(root.length))
}

/**
 * At most two steps. Failing tests come first and alone: committing or opening a PR on top of them is the wrong next move. Tests
 * of unknown outcome allow no commit either.
 */
export function repoSteps(work: RepoWork, repo: { isDirty: boolean; lacksPr: boolean }): RepoStep[] {
  if (work.tests === 'failed') return [STEPS.fix]
  const steps: RepoStep[] = []
  if (repo.isDirty && work.tests !== 'unknown') steps.push(STEPS.commit)
  if (repo.lacksPr) steps.push(STEPS.pr)
  return steps
}
