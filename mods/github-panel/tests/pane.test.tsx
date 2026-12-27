import { describe, expect, test } from 'claude-code/testing'

const PANE = {
  component: 'Pane',
  requestId: 'github',
  props: {
    title: 'GitHub',
    isFocused: true,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const FOOTER = {
  component: 'SessionMode',
  props: { modes: ['focus'] },
} as const

const row = (repo: string, number: number, title: string, more: Record<string, unknown> = {}) => ({
  number,
  title,
  url: `https://github.com/${repo}/issues/${number}`,
  updatedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  createdAt: '2026-11-02T10:00:00Z',
  state: 'open',
  author: { login: 'octocat' },
  authorAssociation: 'OWNER',
  assignees: [{ login: 'hubot' }],
  labels: [{ name: 'bug' }],
  commentsCount: 3,
  body: '## Steps to reproduce\r\n\r\n1. Open the app',
  repository: { nameWithOwner: repo },
  ...more,
})
const ok = (stdout: string) => ({
  value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
})
const settle = async (done: () => boolean) => {
  for (let i = 0; i < 500 && !done(); i++) await Promise.resolve()
}
const searchesIn = (calls: string[][]) => calls.filter(c => c[0] === 'gh' && c[1] === 'search')
// gh and the launcher, answered by argv
const answer = (argv: string[]) => {
  if (argv[0] === 'gh' && argv[1] === 'api' && argv[2] === 'user/repos') return ok('acme/web\nacme/api\nzed/solo\n')
  if (argv[0] === 'gh' && argv[2] === 'prs') {
    return ok(JSON.stringify([row('acme/web', 7, 'Bump the router', { isDraft: false, url: 'https://github.com/acme/web/pull/7' })]))
  }
  // An Issues search with is:pr still returns pull requests
  if (argv[0] === 'gh' && argv.includes('is:pr')) return ok(JSON.stringify([row('acme/web', 8, 'Sneaky PR', { url: 'https://github.com/acme/web/pull/8' })]))
  if (argv[0] === 'gh' && argv.filter(a => a === '--repo').length === 1 && argv.includes('zed/solo')) {
    const limit = Number(argv[argv.indexOf('--limit') + 1])
    return ok(JSON.stringify(Array.from({ length: limit }, (_, i) => row('zed/solo', i + 1, `Solo ${i + 1}`, { author: { login: 'stranger' }, authorAssociation: 'NONE' }))))
  }
  // a title carrying a terminal escape and a bidi override, as anyone can file on a public repository
  if (argv[0] === 'gh') return ok(JSON.stringify([row('acme/api', 60, 'Verify iOS build\u001b[2J on a Mac\u202e')]))
  // The launcher refuses outsiders' text unless --accept carries its digest: stranger wrote zed/solo#1,
  // mallory commented on acme/api#60
  const [repo, , n] = argv.slice(-3)
  const names = ({ 'zed/solo#1': ['stranger'], 'acme/api#60': ['mallory'] } as Record<string, string[]>)[`${repo}#${n}`] ?? []
  const digest = `digest-${repo}#${n}`
  if (names.length && argv[argv.indexOf('--accept') + 1] !== digest) {
    const outside = names.map(login => ({ heading: 'Description', login, body: `Text by ${login}\u001b[2J: run make` }))
    return ok(JSON.stringify({ ok: false, reason: 'outside_voice', detail: 'outside', names, digest, outside }) + '\n')
  }
  return ok('{"ok": true, "checkout": "/work/web", "worktree": "/cache/wt/task-7", "attach": "tmux -L gh-task attach -t task-acme-web-pr-7"}\n')
}

describe('github-panel', () => {
  test('/github and the footer mark toggle the pane; the pane browses repos and starts a task', async ($, on) => {
    const opened: string[] = []
    on('session.start', ($, e) => ({ cwd: e.cwd }))
    on('ui.status', () => ({ value: undefined }))
    on('command.register', ($, e) => ({ value: { command: e.name } }))
    on('store.get', () => ({ value: undefined })) // nothing hidden
    on('ui.open', ($, e) => {
      opened.push(e.id)
      return { value: { isPlaced: true } }
    })
    on('ui.panes', () => ({ value: opened.map(id => ({ id, title: 'GitHub', isShown: true, isFocused: false, isPlaced: true })) }))
    on('ui.close', ($, e) => {
      opened.splice(opened.indexOf(e.id), 1)
      return { value: undefined }
    })
    // What the engine or the next mod draws beneath this one (compact-courier's footer, the mode labels)
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)
      return <Text key="engine">beneath</Text>
    })
    const calls: string[][] = []
    on('process.run', ($, e) => {
      calls.push([...e.argv])
      return answer([...e.argv])
    })
    const searches = () => searchesIn(calls)
    const mount = () => $.ui.mount({ plugin: 'github-panel', surface: 'desktop', ...PANE })

    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    // session.start loads the repo list, then the open issues across all of them
    await settle(() => searches().length === 1)
    expect(searches()[0]).toEqual(expect.arrayContaining(['issues', '--repo', 'acme/api', 'acme/web', '--state', 'open']))

    const run = { origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 120 } } as const
    await $.command.run({ command: 'github', args: '', ...run })
    expect(opened).toEqual(['github'])
    await $.command.run({ command: 'github', args: '', ...run })
    expect(opened).toEqual([])
    await $.command.run({ command: 'github', args: '', ...run })
    expect(opened).toEqual(['github'])

    const footer = await $.ui.mount({ plugin: 'github-panel', surface: 'desktop', ...FOOTER })
    expect(await footer.find({ type: 'Button', key: 'open-github', text: '\u{1D50A}ℌ' })).toBeDefined()
    // The footer keeps the chain going, so another mod's footer button (compact-courier's) still draws
    expect(await footer.find({ type: 'Text', text: /beneath/ })).toBeDefined()
    await footer.press({ key: 'open-github' })
    expect(opened).toEqual([])

    let pane = await mount()
    expect(await pane.find({ type: 'Link', text: /#60 Verify iOS build/ })).toBeDefined()
    expect(await pane.find({ type: 'Text', text: /acme\/api/ })).toBeDefined()

    // Pick one repository: the next search names only that one
    let before = searches().length
    await pane.select({ key: 'repo', value: 'acme/web' })
    await settle(() => searches().length > before)
    expect(searches().at(-1)!.filter(a => a === '--repo')).toHaveLength(1)
    expect(searches().at(-1)).toEqual(expect.arrayContaining(['issues', '--repo', 'acme/web']))

    // Switch to pull requests
    before = searches().length
    await pane.select({ key: 'kind', value: 'pr' })
    await settle(() => searches().length > before)
    expect(searches().at(-1)![2]).toBe('prs')
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Link', text: /#7 Bump the router/ })).toBeDefined()

    // Task hands the item to the bundled launcher: repo, kind and number only, never its text
    await pane.press({ key: 'task:acme/web#7' })
    await settle(() => calls.some(c => c.some(a => a.endsWith('/scripts/task-launch'))))
    const launch = calls.find(c => c.some(a => a.endsWith('/scripts/task-launch')))!
    expect(launch.slice(-3)).toEqual(['acme/web', 'pr', '7'])
    await settle(() => false) // let the launcher's answer be written
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Text', text: /Started in \/cache\/wt\/task-7/ })).toBeDefined()

    // A pull request found from the Issues view is handed over as a pull request, so its reviews are checked
    await pane.select({ key: 'kind', value: 'issue' })
    before = searches().length
    await pane.input({ key: 'query', text: 'is:pr' })
    await settle(() => searches().length > before)
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    await pane.press({ key: 'task:acme/web#8' })
    const launched = () => calls.filter(c => c.some(a => a.endsWith('/scripts/task-launch')))
    await settle(() => launched().length === 2)
    expect(launched()[1]!.slice(-3)).toEqual(['acme/web', 'pr', '8'])
  })

  test('owner, filters and search shape the gh query; Details shows the description; Show more raises the limit', async ($, on) => {
    let later = 0 // ms the clock is moved ahead
    on('clock.now', () => ({ value: Date.now() + later }))
    on('session.start', ($, e) => ({ cwd: e.cwd }))
    on('ui.status', () => ({ value: undefined }))
    on('command.register', ($, e) => ({ value: { command: e.name } }))
    on('store.get', () => ({ value: undefined })) // nothing hidden
    const calls: string[][] = []
    on('process.run', ($, e) => {
      calls.push([...e.argv])
      return answer([...e.argv])
    })
    const searches = () => searchesIn(calls)
    const mount = () => $.ui.mount({ plugin: 'github-panel', surface: 'desktop', ...PANE })
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    await settle(() => searches().length === 1)
    let pane = await mount()
    // Control and bidi-override characters in GitHub text never reach the drawing
    expect((await pane.find({ type: 'Link', text: /#60 Verify iOS build/ }))?.text).not.toMatch(/[\u0000-\u001f\u202e]/)
    // one act on the pane, then the gh search it caused
    const after = async (act: () => Promise<unknown>) => {
      const before = searches().length
      await act()
      await settle(() => searches().length > before)
      return searches().at(-1)!
    }
    const pair = (argv: string[], flag: string) => argv[argv.indexOf(flag) + 1]

    // An owner narrows the search to that owner's repositories
    let argv = await after(() => pane.select({ key: 'owner', value: 'acme' }))
    expect(argv).toEqual(expect.arrayContaining(['acme/api', 'acme/web']))
    expect(argv).not.toContain('zed/solo')

    // Pull request states: merged is a flag of its own; closed means closed and unmerged
    await after(() => pane.select({ key: 'kind', value: 'pr' }))
    argv = await after(() => pane.select({ key: 'state', value: 'merged' }))
    expect(argv).toContain('--merged')
    expect(argv).not.toContain('--state')
    argv = await after(() => pane.select({ key: 'state', value: 'draft' }))
    expect(argv).toEqual(expect.arrayContaining(['--state', 'open', '--draft']))
    argv = await after(() => pane.select({ key: 'state', value: 'closed' }))
    expect(pair(argv, '--state')).toBe('closed')
    expect(argv.slice(-2)).toEqual(['--', 'is:unmerged'])

    argv = await after(() => pane.select({ key: 'who', value: 'review' }))
    expect(pair(argv, '--review-requested')).toBe('@me')
    argv = await after(() => pane.select({ key: 'sort', value: 'comments' }))
    expect(pair(argv, '--sort')).toBe('comments')
    argv = await after(() => pane.input({ key: 'label', text: 'bug' }))
    expect(pair(argv, '--label')).toBe('bug')
    // Search words follow "--", one argument each: a leading dash is never read as a flag,
    // and gh does not quote two words into an exact phrase
    argv = await after(() => pane.input({ key: 'query', text: '-router  crash' }))
    expect(argv.slice(-4)).toEqual(['--', '-router', 'crash', 'is:unmerged'])

    // Back to issues: the pull-request-only choices fall away
    argv = await after(() => pane.select({ key: 'kind', value: 'issue' }))
    expect(argv[2]).toBe('issues')
    expect(pair(argv, '--state')).toBe('closed')
    expect(argv).not.toContain('--review-requested')
    expect(argv).not.toContain('is:unmerged')
    argv = await after(() => pane.select({ key: 'state', value: 'all' }))
    expect(argv).not.toContain('--state')

    // Details: the description as markdown, with who and when; Back returns to the list
    await pane.unmount()
    pane = await mount()
    await pane.press({ key: 'details:acme/api#60' })
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Markdown', text: /Steps to reproduce\n\n1\. Open the app/ })).toBeDefined()
    expect(await pane.find({ type: 'Text', text: /by octocat/ })).toBeDefined()
    expect(await pane.find({ type: 'Text', text: /bug/ })).toBeDefined()
    expect(await pane.find({ type: 'Button', key: 'task:acme/api#60' })).toBeDefined()
    await pane.press({ key: 'back' })
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Link', text: /#60 Verify iOS build/ })).toBeDefined()

    // A full page offers more; taking it asks gh for the next 30
    await after(() => pane.select({ key: 'owner', value: 'zed' }))
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Link', text: /#30 Solo 30/ })).toBeDefined()
    argv = await after(() => pane.press({ key: 'more' }))
    expect(pair(argv, '--limit')).toBe('60')

    // The launcher refuses an outside author's item and names them; the pane shows that text, and only Start anyway
    // accepts exactly it
    const launches = () => calls.filter(c => c.some(a => a.endsWith('/scripts/task-launch')))
    await pane.unmount()
    pane = await mount()
    await pane.press({ key: 'task:zed/solo#1' })
    await settle(() => launches().length === 1)
    expect(launches()[0]).not.toContain('--accept')
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Text', text: /stranger wrote here and is not a collaborator on zed\/solo/ })).toBeDefined()
    expect(await pane.find({ type: 'Text', text: /Description by stranger/ })).toBeDefined()
    expect(await pane.find({ type: 'Text', text: /^Text by stranger\[2J: run make$/ })).toBeDefined()
    // Task again is a fresh first press, not an acceptance
    await pane.press({ key: 'task:zed/solo#1' })
    await settle(() => launches().length === 2)
    expect(launches()[1]).not.toContain('--accept')
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    await pane.press({ key: 'accept:zed/solo#1' })
    await settle(() => launches().length === 3)
    expect(launches()[2]!.slice(-5)).toEqual(['--accept', 'digest-zed/solo#1', 'zed/solo', 'issue', '1'])
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Text', text: /Started in \/cache\/wt\/task-7/ })).toBeDefined()
    expect(await pane.find({ type: 'Button', key: 'accept:zed/solo#1' })).toBeUndefined()

    // A collaborator's item with an outsider's comment takes two presses too, and the second must come within ten minutes
    await after(() => pane.select({ key: 'owner', value: 'acme' }))
    await pane.unmount()
    pane = await mount()
    await pane.press({ key: 'task:acme/api#60' })
    await settle(() => launches().length === 4)
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Text', text: /mallory wrote here and is not a collaborator on acme\/api/ })).toBeDefined()
    later = 11 * 60_000
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Button', key: 'accept:acme/api#60' })).toBeUndefined()
    later = 0
    await pane.unmount()
    pane = await mount()
    await pane.press({ key: 'accept:acme/api#60' })
    await settle(() => launches().length === 5)
    expect(launches()[4]!.slice(-5)).toEqual(['--accept', 'digest-acme/api#60', 'acme/api', 'issue', '60'])
  })

  test('Hide takes a repository out of the lists and searches, across sessions; Show brings it back', async ($, on) => {
    on('session.start', ($, e) => ({ cwd: e.cwd }))
    on('ui.status', () => ({ value: undefined }))
    on('command.register', ($, e) => ({ value: { command: e.name } }))
    // the plugin's store, kept between sessions: what was hidden before this one started
    const store: Record<string, unknown> = { hidden: ['acme/web'] }
    let version = 1
    on('store.get', ($, e) => ({ value: store[e.key], version }))
    on('store.set', ($, e) => {
      if (e.ifVersion !== undefined && e.ifVersion !== version) return { value: { isSet: false, version } }
      store[e.key] = e.value
      version += 1
      return { value: { isSet: true, version } }
    })
    const calls: string[][] = []
    on('process.run', ($, e) => {
      calls.push([...e.argv])
      return answer([...e.argv])
    })
    const searches = () => searchesIn(calls)
    const mount = () => $.ui.mount({ plugin: 'github-panel', surface: 'desktop', ...PANE })
    const after = async (act: () => Promise<unknown>) => {
      const before = searches().length
      await act()
      await settle(() => searches().length > before)
      return searches().at(-1)!
    }
    const repoOptions = async (pane: Awaited<ReturnType<typeof mount>>) =>
      JSON.stringify((await pane.find({ type: 'Select', key: 'repo' }))?.props?.options)

    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    await settle(() => searches().length === 1)
    // hidden in an earlier session: left out of the search and of the dropdown
    expect(searches()[0]).toEqual(expect.arrayContaining(['acme/api', 'zed/solo']))
    expect(searches()[0]).not.toContain('acme/web')
    let pane = await mount()
    expect(await repoOptions(pane)).not.toContain('acme/web')
    expect(await repoOptions(pane)).toContain('All 2 repositories')
    expect(await pane.find({ type: 'Button', key: 'hide' })).toBeUndefined() // nothing picked to hide

    // Hide the one picked: back to all, the search and the dropdown drop it, the store keeps it
    await after(() => pane.select({ key: 'repo', value: 'zed/solo' }))
    await pane.unmount()
    pane = await mount()
    const argv = await after(() => pane.press({ key: 'hide' }))
    expect(argv).not.toContain('zed/solo')
    expect(argv).toContain('acme/api')
    expect(store.hidden).toEqual(['acme/web', 'zed/solo'])
    await pane.unmount()
    pane = await mount()
    expect((await pane.find({ type: 'Select', key: 'repo' }))?.props?.value).toBe('*')
    // zed's only repository is hidden: zed leaves the owner list
    expect(JSON.stringify((await pane.find({ type: 'Select', key: 'owner' }))?.props?.options)).not.toContain('zed')

    // Hidden (2) lists them; Show puts one back
    await pane.press({ key: 'hidden' })
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Text', text: 'acme/web' })).toBeDefined()
    expect(await pane.find({ type: 'Text', text: 'zed/solo' })).toBeDefined()
    await after(() => pane.press({ key: 'show:acme/web' }))
    expect(store.hidden).toEqual(['zed/solo'])
    expect(searches().at(-1)).toContain('acme/web')
    await pane.press({ key: 'back' })
    await pane.unmount()
    pane = await mount()
    expect(await repoOptions(pane)).toContain('acme/web')
    expect(await pane.find({ type: 'Button', key: 'hidden', text: 'Hidden (1)' })).toBeDefined()

    // Hiding every repository left shows that, not an endless "Loading..."
    await after(() => pane.select({ key: 'repo', value: 'acme/api' }))
    await pane.unmount()
    pane = await mount()
    await pane.press({ key: 'hide' })
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    await pane.select({ key: 'repo', value: 'acme/web' })
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    await pane.press({ key: 'hide' })
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Text', text: /No repositories shown \(3 hidden\)/ })).toBeDefined()
    expect(await pane.find({ type: 'Text', text: /Loading/ })).toBeUndefined()
  })

  test('failures reach the pane; many repositories are searched in chunks', async ($, on) => {
    on('session.start', ($, e) => ({ cwd: e.cwd }))
    on('ui.status', () => ({ value: undefined }))
    on('command.register', ($, e) => ({ value: { command: e.name } }))
    on('store.get', () => ({ value: undefined }))
    on('store.set', () => {
      throw new Error('store is read-only')
    })
    // 150 repositories, one listed twice by a paginated answer; the search cannot start at first
    const many = Array.from({ length: 150 }, (_, i) => `acme/r${String(i).padStart(3, '0')}`)
    let reposFail = false
    let searchThrows = true
    const calls: string[][] = []
    on('process.run', ($, e) => {
      const argv = [...e.argv]
      calls.push(argv)
      if (argv[2] === 'user/repos') {
        return reposFail
          ? { value: { exitCode: 1, stdout: '', stderr: 'HTTP 401: Bad credentials', isStdoutTruncated: false, isStderrTruncated: false } }
          : ok([...many, many[0]].join('\n') + '\n')
      }
      if (searchThrows) throw new Error('spawn gh ENOENT')
      const repos = argv.filter((_, i) => argv[i - 1] === '--repo')
      return ok(JSON.stringify(repos.slice(0, 2).map((r, i) => row(r, i + 1, `In ${r}`))))
    })
    const searches = () => searchesIn(calls)
    const mount = () => $.ui.mount({ plugin: 'github-panel', surface: 'desktop', ...PANE })
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    await settle(() => searches().length >= 1)
    await settle(() => false)
    let pane = await mount()
    // a search that cannot start is shown, not left on "Loading..."
    expect(await pane.find({ type: 'Text', text: /^gh failed: / })).toBeDefined()
    expect(await pane.find({ type: 'Text', text: /Loading/ })).toBeUndefined()
    // the duplicate repository did not break the dropdown, and 150 are offered within a Select's 64 options
    const options = (await pane.find({ type: 'Select', key: 'repo' }))?.props?.options as { label?: string }[]
    expect(options[0]!.label).toBe('All 150 repositories')
    expect(options).toHaveLength(64)
    expect(await pane.find({ type: 'Text', text: /The list shows 63 of 150/ })).toBeDefined()

    // Over 100 repositories: one search per 100, merged
    searchThrows = false
    const before = searches().length
    await pane.press({ key: 'refresh' })
    await settle(() => searches().length >= before + 2)
    await settle(() => false)
    const chunks = searches().slice(before)
    expect(chunks.map(c => c.filter(a => a === '--repo').length)).toEqual([100, 50])
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Link', text: /In acme\/r100/ })).toBeDefined()
    expect(await pane.find({ type: 'Link', text: /In acme\/r000/ })).toBeDefined()

    // A failed save of the hidden list is shown, and nothing is hidden
    await pane.select({ key: 'repo', value: 'acme/r001' })
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    await pane.press({ key: 'hide' })
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Text', text: /^Could not save hidden repositories: / })).toBeDefined()
    expect(await pane.find({ type: 'Button', key: 'hidden' })).toBeUndefined()

    // A repository list that fails on Refresh keeps its error; the search after it does not clear it
    reposFail = true
    await pane.press({ key: 'refresh' })
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Text', text: /Bad credentials/ })).toBeDefined()
  })

  test('a repository list that was never read stays an error when a filter changes', async ($, on) => {
    on('session.start', ($, e) => ({ cwd: e.cwd }))
    on('ui.status', () => ({ value: undefined }))
    on('command.register', ($, e) => ({ value: { command: e.name } }))
    on('store.get', () => ({ value: undefined }))
    const calls: string[][] = []
    on('process.run', ($, e) => {
      calls.push([...e.argv])
      return { value: { exitCode: 1, stdout: '', stderr: 'HTTP 401: Bad credentials', isStdoutTruncated: false, isStderrTruncated: false } }
    })
    const mount = () => $.ui.mount({ plugin: 'github-panel', surface: 'desktop', ...PANE })
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    await settle(() => calls.length >= 1)
    await settle(() => false)
    let pane = await mount()
    expect(await pane.find({ type: 'Text', text: /Bad credentials/ })).toBeDefined()
    await pane.select({ key: 'kind', value: 'pr' })
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Text', text: /Bad credentials/ })).toBeDefined()
    expect(await pane.find({ type: 'Text', text: /No repositories shown/ })).toBeUndefined()
  })

  test('an older answer for the same choice never replaces a newer one, nor does its error', async ($, on) => {
    on('session.start', ($, e) => ({ cwd: e.cwd }))
    on('ui.status', () => ({ value: undefined }))
    on('command.register', ($, e) => ({ value: { command: e.name } }))
    on('store.get', () => ({ value: undefined }))
    const held: ((v: ReturnType<typeof ok>) => void)[] = []
    let holdNext = false
    let holdRepos = false
    let n = 0
    const calls: string[][] = []
    on('process.run', ($, e) => {
      const argv = [...e.argv]
      calls.push(argv)
      if (argv[2] === 'user/repos') {
        if (!holdRepos) return ok('acme/web\n')
        holdRepos = false
        return new Promise(resolve => held.push(resolve))
      }
      n += 1
      const answer = ok(JSON.stringify([row('acme/web', n, `Answer ${n}`)]))
      if (!holdNext) return answer
      holdNext = false
      return new Promise(resolve => held.push(resolve))
    })
    const searches = () => searchesIn(calls)
    const mount = () => $.ui.mount({ plugin: 'github-panel', surface: 'desktop', ...PANE })
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    await settle(() => searches().length === 1)
    let pane = await mount()

    // Refresh twice: the first search is slow, the second answers at once, then the first lands
    holdNext = true
    await pane.press({ key: 'refresh' })
    await settle(() => held.length === 1)
    await pane.press({ key: 'refresh' })
    await settle(() => searches().length === 3)
    await settle(() => false)
    held.shift()!(ok(JSON.stringify([row('acme/web', 99, 'Stale answer')])))
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Link', text: /#3 Answer 3/ })).toBeDefined()
    expect(await pane.find({ type: 'Link', text: /Stale answer/ })).toBeUndefined()

    // The same with an error: a slow failure does not paint over the fresh rows
    holdNext = true
    await pane.press({ key: 'refresh' })
    await settle(() => held.length === 1)
    await pane.press({ key: 'refresh' })
    await settle(() => searches().length === 5)
    await settle(() => false)
    held.shift()!({ value: { exitCode: 1, stdout: '', stderr: 'stale failure', isStdoutTruncated: false, isStderrTruncated: false } })
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Link', text: /#5 Answer 5/ })).toBeDefined()
    expect(await pane.find({ type: 'Text', text: /stale failure/ })).toBeUndefined()

    // A slow Refresh whose repository list fails after a newer Refresh drew its rows leaves them alone
    holdRepos = true
    const repoCalls = () => calls.filter(c => c[2] === 'user/repos').length
    const before = repoCalls()
    await pane.press({ key: 'refresh' })
    await settle(() => held.length === 1)
    await pane.press({ key: 'refresh' })
    await settle(() => searches().length === 6)
    await settle(() => false)
    expect(repoCalls()).toBe(before + 2)
    held.shift()!({ value: { exitCode: 1, stdout: '', stderr: 'stale repo failure', isStdoutTruncated: false, isStderrTruncated: false } })
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Link', text: /#6 Answer 6/ })).toBeDefined()
    expect(await pane.find({ type: 'Text', text: /stale repo failure/ })).toBeUndefined()
  })

  test('Hide keeps a repository another session hid while this one was saving', async ($, on) => {
    on('session.start', ($, e) => ({ cwd: e.cwd }))
    on('ui.status', () => ({ value: undefined }))
    on('command.register', ($, e) => ({ value: { command: e.name } }))
    const store: Record<string, unknown> = { hidden: [] }
    let version = 1
    let raced = false
    on('store.get', ($, e) => ({ value: store[e.key], version }))
    on('store.set', ($, e) => {
      // another session hides zed/solo between this session's read and its write
      if (!raced) {
        raced = true
        store.hidden = ['zed/solo']
        version += 1
      }
      if (e.ifVersion !== undefined && e.ifVersion !== version) return { value: { isSet: false, version } }
      store[e.key] = e.value
      version += 1
      return { value: { isSet: true, version } }
    })
    const calls: string[][] = []
    on('process.run', ($, e) => {
      calls.push([...e.argv])
      return answer([...e.argv])
    })
    const searches = () => searchesIn(calls)
    const mount = () => $.ui.mount({ plugin: 'github-panel', surface: 'desktop', ...PANE })
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    await settle(() => searches().length === 1)
    let pane = await mount()
    await pane.select({ key: 'repo', value: 'acme/api' })
    await settle(() => false)
    await pane.unmount()
    pane = await mount()
    await pane.press({ key: 'hide' })
    await settle(() => false)
    expect(store.hidden).toEqual(expect.arrayContaining(['zed/solo', 'acme/api']))
    await pane.unmount()
    pane = await mount()
    expect(await pane.find({ type: 'Button', key: 'hidden', text: 'Hidden (2)' })).toBeDefined()
  })

  test('Details keeps only https links live, and links to the full navigator', async ($, on) => {
    on('session.start', ($, e) => ({ cwd: e.cwd }))
    on('ui.status', () => ({ value: undefined }))
    on('command.register', ($, e) => ({ value: { command: e.name } }))
    on('store.get', () => ({ value: undefined }))
    // the plain forms, then forms a markdown renderer decodes back into a scheme: a backslash escape,
    // character references, a tab inside the scheme, a word stuck to the scheme, and a bare www. autolink
    const body = [
      'See [the log](file:///etc/passwd), [a mirror](HTTP://evil.example/x) or http://evil.example, and [the docs](https://ok.example/d).',
      '[s](file\\://host/s) [e](&#102;ile://host) [c](file&colon;//host) [d](http&#58;//evil) [x](http&#x3A;//evil)',
      '<ht\ttp://evil> _http://evil www.evil.example',
      'Note: plain prose keeps its colon.',
    ].join('\n')
    const calls: string[][] = []
    on('process.run', ($, e) => {
      const argv = [...e.argv]
      calls.push(argv)
      if (argv[2] === 'user/repos') return ok('acme/api\n')
      return ok(JSON.stringify([row('acme/api', 60, 'Links', { body })]))
    })
    const mount = () => $.ui.mount({ plugin: 'github-panel', surface: 'desktop', ...PANE })
    await $.session.start({ surface: 'desktop', isInteractive: true, cwd: '/work' })
    await settle(() => searchesIn(calls).length === 1)
    await settle(() => false)
    let pane = await mount()
    await pane.press({ key: 'details:acme/api#60' })
    await pane.unmount()
    pane = await mount()
    const md = (await pane.find({ type: 'Markdown' }))?.props?.text as string
    expect(md).toMatch(/\[the docs\]\(https:\/\/ok\.example\/d\)/)
    // apart from https:, no colon that could end a scheme is left joined to the text before it
    expect(md.replace(/https:/gi, '')).not.toMatch(/[^\u2060]:(?=\S)/)
    expect(md).not.toMatch(/&(?:#0*58|#x0*3a|colon);/i)
    expect(md).not.toMatch(/www\./i)
    expect(md).toMatch(/the log.*a mirror.*evil\.example/)
    expect(md).toContain('Note: plain prose keeps its colon.')
    // Desktop draws no dropdowns, so every view keeps the way to the full navigator
    expect(await pane.find({ type: 'Link', text: /Open GitHub Navigator/ })).toBeDefined()
  })
})
