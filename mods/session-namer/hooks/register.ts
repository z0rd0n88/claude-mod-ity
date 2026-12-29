import type { EngineInterface, Register } from 'claude-code'

// Step 1 of PLAN.md, the tracer bullet: it proves what a mod can read and write of a session's
// title. It renames to a fixed test title and is replaced in step 2.

const TICK_MS = 240_000
const TEST_TITLE = 'namer-test[claude-mod-ity]'
// A session is renamed only after a prompt holds this word on a line of its own, so a session
// that loads the mod without being opened for the test is left alone.
const MARKER = 'namer-test-go'
// The Desktop app's session tools, by the name in `mcp__ccd_session_mgmt__set_session_title`.
const APP_SERVER = 'ccd_session_mgmt'
const APP_TOOL = 'set_session_title'

// The test rename runs once per session.
let isDone = false

function show(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value)
  } catch {
    return String(value)
  }
}

// The engine leads each line with the mod's name.
function say($: EngineInterface, text: string): void {
  $.ui.log(text)
}

/** The answer of one read as text, or why it failed. Never throws. */
async function tell(read: () => Promise<unknown>): Promise<string> {
  try {
    return show(await read())
  } catch (err) {
    return `threw ${String(err)}`
  }
}

/** This session's name in `claude agents --json`, quoted, or why there is none. */
async function agentsName($: EngineInterface): Promise<string> {
  const id = await $.session.id()
  const { exitCode, stdout, stderr } = await $.process.run(['claude', 'agents', '--json'])
  if (exitCode !== 0) return `claude agents exited ${exitCode}: ${stderr.slice(0, 200)}`
  const rows = JSON.parse(stdout) as { sessionId?: string; name?: string }[]
  const row = rows.find(r => r.sessionId === id)
  if (row === undefined) return `no row for ${id} in ${rows.length} rows`
  return row.name === undefined ? 'row has no name' : show(row.name)
}

/** One `set_session_title` call; true when the app took it. A refusal is logged, never thrown. */
async function setAppTitle($: EngineInterface, asApp: boolean): Promise<boolean> {
  const shape = `$.mcp.call(${show(APP_SERVER)}, ${show(APP_TOOL)}, { session_id: "self", title }${asApp ? ', { asApp: true }' : ''})`
  say($, `attempting ${shape}`)
  try {
    const result = await $.mcp.call(APP_SERVER, APP_TOOL, { session_id: 'self', title: TEST_TITLE }, asApp ? { asApp: true } : undefined)
    say($, `${shape} ${result.isError ? 'answered with an error' : 'worked'}: ${show(result.content).slice(0, 600)}`)
    return !result.isError
  } catch (err) {
    say($, `${shape} threw: ${String(err)}`)
    return false
  }
}

async function tick($: EngineInterface): Promise<void> {
  if (isDone) return
  const messages = await $.session.messages({ last: 50 })
  // A whole line, not a whole message: a session started by another session gets its prompt wrapped.
  const isAsked = (text: string) => text.split('\n').some(line => line.trim() === MARKER)
  if ('deny' in messages || !messages.some(m => m.role === 'user' && isAsked(m.text))) return
  isDone = true

  say($, `session id ${await tell(() => $.session.id())}`)
  say($, `title read from claude agents --json: ${await tell(() => agentsName($))}`)
  say($, `$.session.repo() = ${await tell(() => $.session.repo())}`)
  say($, `$.session.cwd() = ${await tell(() => $.session.cwd())}, $.session.root() = ${await tell(() => $.session.root())}`)
  say($, `$.session.surface() = ${await tell(() => $.session.surface())}, $.session.surfaces() = ${await tell(() => $.session.surfaces())}`)
  say($, `"rename" in $.command.list(): ${await tell(async () => (await $.command.list()).some(c => c.name === 'rename'))}`)

  // Not awaited before the app's call: a command is queued until the session is idle, and the
  // two write paths are tested apart.
  say($, `attempting $.command.run({ command: "rename", args: ${show(TEST_TITLE)} })`)
  void $.command.run({ command: 'rename', args: TEST_TITLE }).then(
    async result => say($, `/rename resolved: ${show(result)}; claude agents --json now ${await tell(() => agentsName($))}`),
    err => say($, `/rename refused: ${String(err)}`),
  )

  if (!(await setAppTitle($, false))) await setAppTitle($, true)
  say($, `after set_session_title, claude agents --json has ${await tell(() => agentsName($))}`)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    $.clock.every(TICK_MS, () => void tick($).catch(err => say($, `tick failed: ${String(err)}`)))
    return started
  })
}
