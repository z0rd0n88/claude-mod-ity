import type { EngineInterface, Register } from 'claude-code'

// Step 1 of PLAN.md, the tracer bullet: it proves what a mod can read and write of a session's
// title. It renames to fixed test titles and is replaced in step 2.

const TICK_MS = 240_000
// Each write path sets its own title, so the reads after it show which names that path changed.
const APP_TITLE = 'namer-test-app[claude-mod-ity]'
const COMMAND_TITLE = 'namer-test[claude-mod-ity]'
// A session is renamed only after a prompt holds this word on a line of its own, so a session
// that loads the mod without being opened for the test is left alone.
const MARKER = 'namer-test-go'
// The second way to ask, for a session whose prompts the mod does not see: a file of that name.
const ASK_FILE = 'test -e "$HOME/.local/state/claude-mod-ity-verify/namer-test-go"'
// The Desktop app's session tools, by the name in `mcp__ccd_session_mgmt__set_session_title`.
const APP_SERVER = 'ccd_session_mgmt'
// A cloud session has this server in its place, by the name in `mcp__claude-code-remote__set_session_title`.
const CLOUD_SERVER = 'claude-code-remote'
// How long a write is given to reach the other name before both are read.
const SETTLE_MS = 3000
// Desktop keeps no `$.ui.log` line in the transcript, so every line also goes to this file,
// which only its owner can read.
const KEEP = 'umask 077; mkdir -p "$HOME/.local/state/claude-mod-ity-verify" && cat >> "$HOME/.local/state/claude-mod-ity-verify/session-namer.log"'

// The test renames run once per session.
let isDone = false

function show(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value)
  } catch {
    return String(value)
  }
}

/** One line in the log file. Never throws. */
async function keep($: EngineInterface, text: string): Promise<void> {
  try {
    await $.process.run(['sh', '-c', KEEP], { stdin: `${await $.session.id()} ${text}\n` })
  } catch {
    // Nowhere else to say it.
  }
}

/** One line on screen (the engine leads it with the mod's name) and in the log file. Never throws. */
async function say($: EngineInterface, text: string): Promise<void> {
  $.ui.log(text)
  await keep($, text)
}

/** Whether the file that asks for the test is there. */
async function hasAskFile($: EngineInterface): Promise<boolean> {
  try {
    return (await $.process.run(['sh', '-c', ASK_FILE])).exitCode === 0
  } catch {
    return false
  }
}

/** The answer of one read as text, or why it failed. Never throws. */
async function tell(read: () => Promise<unknown>): Promise<string> {
  try {
    return show(await read())
  } catch (err) {
    return `threw ${String(err)}`
  }
}

/** This session's name in `claude agents --json`, or why there is none. */
async function agentsName($: EngineInterface): Promise<string> {
  const id = await $.session.id()
  const { exitCode, stdout, stderr } = await $.process.run(['claude', 'agents', '--json'])
  if (exitCode !== 0) return `claude agents exited ${exitCode}: ${stderr.slice(0, 200)}`
  const rows = JSON.parse(stdout) as { sessionId?: string; name?: string }[]
  const row = rows.find(r => r.sessionId === id)
  if (row === undefined) return `no row for ${id} in ${rows.length} rows`
  return row.name ?? 'row has no name'
}

/** What the cloud's `get_session` answers for this session, as text. */
async function cloudSession($: EngineInterface): Promise<string> {
  const result = await $.mcp.call(CLOUD_SERVER, 'get_session', {})
  return result.content.map(block => block.text ?? '').join(' ')
}

/** This session's title where the app shows it: the Desktop sidebar's with who set it, or the cloud's record. */
async function sidebarTitle($: EngineInterface): Promise<string> {
  let note = ''
  try {
    const result = await $.mcp.call(APP_SERVER, 'get_session', { session_id: 'self' })
    const text = result.content[0]?.text ?? ''
    const label = (JSON.parse(text) as { label?: string }).label
    if (label !== undefined) return label
    note = `${APP_SERVER} get_session gave no label in ${text.slice(0, 150)}; `
  } catch {
    // No Desktop app behind this session, or an answer that is not the app's: read the cloud's.
  }
  return `${note}${CLOUD_SERVER} get_session: ${(await cloudSession($)).slice(0, 300)}`
}

/** Both names as they stand, in one line. */
async function names($: EngineInterface): Promise<string> {
  return `claude agents --json has ${await tell(() => agentsName($))}; the sidebar has ${await tell(() => sidebarTitle($))}`
}

/** One `set_session_title` call; true when the app took it. A refusal is logged, never thrown. */
async function setAppTitle($: EngineInterface, asApp: boolean): Promise<boolean> {
  const shape = `$.mcp.call(${show(APP_SERVER)}, "set_session_title", { session_id: "self", title: ${show(APP_TITLE)} }${asApp ? ', { asApp: true }' : ''})`
  await say($, `attempting ${shape}`)
  try {
    const result = await $.mcp.call(APP_SERVER, 'set_session_title', { session_id: 'self', title: APP_TITLE }, asApp ? { asApp: true } : undefined)
    await say($, `${shape} ${result.isError ? 'answered with an error' : 'worked'}: ${show(result.content).slice(0, 600)}`)
    return !result.isError
  } catch (err) {
    await say($, `${shape} threw: ${String(err)}`)
    return false
  }
}

/** The cloud's own `set_session_title`, which takes the session's `session_...` id. A refusal is logged, never thrown. */
async function setCloudTitle($: EngineInterface): Promise<void> {
  try {
    const id = /session_[A-Za-z0-9]+/.exec(await cloudSession($))?.[0]
    if (id === undefined) return await say($, `${CLOUD_SERVER} get_session named no session_ id`)
    const shape = `$.mcp.call(${show(CLOUD_SERVER)}, "set_session_title", { session_id: ${show(id)}, title: ${show(APP_TITLE)} })`
    await say($, `attempting ${shape}`)
    const result = await $.mcp.call(CLOUD_SERVER, 'set_session_title', { session_id: id, title: APP_TITLE })
    await say($, `${shape} ${result.isError ? 'answered with an error' : 'worked'}: ${show(result.content).slice(0, 600)}`)
  } catch (err) {
    await say($, `${CLOUD_SERVER} set_session_title threw: ${String(err)}`)
  }
}

async function tick($: EngineInterface): Promise<void> {
  if (isDone) return
  const messages = await $.session.messages({ last: 50 })
  // A whole line, not a whole message: a session started by another session gets its prompt wrapped.
  const isAsked = (text: string) => text.split('\n').some(line => line.trim() === MARKER)
  const isInPrompt = !('deny' in messages) && messages.some(m => m.role === 'user' && isAsked(m.text))
  const isInFile = await hasAskFile($)
  // Every tick leaves a line in the file, so a silent mod can be told from one that never ran.
  await keep($, `tick: ${'deny' in messages ? 'messages denied' : `${messages.length} messages read`}, marker in a prompt ${isInPrompt}, ask file ${isInFile}`)
  if (!isInPrompt && !isInFile) return
  isDone = true

  await say($, `start: ${await names($)}`)
  await say($, `$.session.repo() = ${await tell(() => $.session.repo())}`)
  await say($, `$.session.cwd() = ${await tell(() => $.session.cwd())}, $.session.root() = ${await tell(() => $.session.root())}`)
  await say($, `$.session.surface() = ${await tell(() => $.session.surface())}, $.session.surfaces() = ${await tell(() => $.session.surfaces())}`)
  await say($, `"rename" in $.command.list(): ${await tell(async () => (await $.command.list()).some(c => c.name === 'rename'))}`)

  if (!(await setAppTitle($, false)) && !(await setAppTitle($, true))) await setCloudTitle($)
  await $.clock.sleep(SETTLE_MS)
  await say($, `after set_session_title: ${await names($)}`)

  // A command is queued until the session is idle, so this waits for the turn in progress.
  await say($, `attempting $.command.run({ command: "rename", args: ${show(COMMAND_TITLE)} })`)
  try {
    await say($, `/rename resolved: ${show(await $.command.run({ command: 'rename', args: COMMAND_TITLE }))}`)
  } catch (err) {
    await say($, `/rename refused: ${String(err)}`)
  }
  await $.clock.sleep(SETTLE_MS)
  await say($, `after /rename: ${await names($)}`)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    $.clock.every(TICK_MS, () => void tick($).catch(err => say($, `tick failed: ${String(err)}`)))
    return started
  })
}
