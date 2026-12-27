import { atom, read, update } from 'claude-code'
import type { Register, EngineInterface } from 'claude-code'

import type { Item, Kind, Nav, Sort, State, Who } from '../types'

const PANE = 'github'
// The full navigator, an artifact that reads the desktop app's local github MCP server; Desktop's pane draws only buttons and links
const NAVIGATOR = 'https://claude.ai/artifact/Y1K4vraWrAd26us8YLNZtb'
const ALL = '*'
const PAGE = 30
const nav = atom(
  { plugin: 'github-panel', key: 'nav' } as const,
  {
    repos: [], hidden: [], owner: ALL, repo: ALL, kind: 'issue', state: 'open', who: 'anyone', sort: 'updated',
    label: '', query: '', limit: PAGE, items: [], launched: {},
  } as Nav,
  { shape: 'nav-6' },
)

/** What the person can choose; a change to any of it starts a new search. */
type Choice = Pick<Nav, 'owner' | 'repo' | 'kind' | 'state' | 'who' | 'sort' | 'label' | 'query' | 'limit'>
const choiceOf = (n: Nav): string =>
  JSON.stringify([n.owner, n.repo, n.kind, n.state, n.who, n.sort, n.label, n.query, n.limit])
const ownerOf = (repo: string): string => repo.slice(0, repo.indexOf('/'))
const visible = (n: Nav): string[] => n.repos.filter(r => !n.hidden.includes(r))
const reposIn = (n: Nav): string[] => visible(n).filter(r => n.owner === ALL || ownerOf(r) === n.owner)

// Text from GitHub and from child processes is drawn in a terminal: drop control characters (C0, C1)
// and bidi overrides, so a title or label cannot move the cursor, recolor the screen or reorder what is read.
const HIDDEN = /[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g
const clean = (s: string): string => s.replace(HIDDEN, ' ').trim()
// Markdown takes tab and newline as its only control characters
const cleanBody = (s: string): string =>
  s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, '')
// Markdown draws https:, http: and file: links, and reads a scheme back out of a backslash escape, a character
// reference or a tab, so the check is on the colon itself: colon references are decoded, then every colon with text
// after it, other than the one ending "https", gets a word joiner before it, and no other scheme can form. A bare
// "www." (an autolink to http:) gets one too.
// ponytail: this also marks colons in code and times ("12:30"); parse the markdown if a copied snippet breaks.
const httpsOnly = (s: string): string =>
  s.replace(/&(?:#0*58|#x0*3a|colon);/gi, ':').replace(/(?<!https):(?=\S)/gi, '\u2060:').replace(/www\./gi, 'www\u2060.')

// Each search takes the next number; only the newest one's rows or failure reach the pane
let latest = 0

// `searchId`, a search's number: its failure is drawn only while it is the newest search
async function fail($: EngineInterface, error: string, searchId?: number): Promise<void> {
  await update($, nav, n => (searchId === undefined || searchId === latest ? { ...n, error: clean(error) } : n))
}
const message = (err: unknown): string => (err instanceof Error ? err.message : String(err))

// gh's stdout, or undefined after the failure is drawn in the pane: an exit code, a process that could not start
// or timed out, and an answer cut off mid-JSON never leave the pane on "Loading..." or on stale rows.
async function gh($: EngineInterface, argv: string[], searchId?: number): Promise<string | undefined> {
  try {
    const ran = await $.process.run(argv, { timeoutMs: 30_000 })
    if (ran.exitCode !== 0) return void (await fail($, ran.stderr.trim() || `gh exited ${ran.exitCode}`, searchId))
    if (ran.isStdoutTruncated) return void (await fail($, 'gh answered with more than the pane can read; narrow the search', searchId))
    return ran.stdout
  } catch (err) {
    return void (await fail($, `gh failed: ${message(err)}`, searchId))
  }
}

// Every repository the account can reach: its own, its organizations', and ones it collaborates on.
// Answers whether the list was read, so Refresh does not paint over its error with the search's.
async function fetchRepos($: EngineInterface, searchId: number): Promise<boolean> {
  const out = await gh($, ['gh', 'api', 'user/repos', '--paginate', '--jq', '.[].full_name'], searchId)
  if (out === undefined) return false
  // A paginated answer can list one repository twice, and a Select refuses a repeated option
  const repos = [...new Set(out.split('\n').filter(Boolean))].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
  try {
    const kept = await $.store.get('hidden')
    const hidden = Array.isArray(kept) ? kept.filter((r): r is string => typeof r === 'string') : []
    // A list read for a search a newer one has overtaken is dropped, and so is that search
    let isNewest = true
    await update($, nav, n => {
      if (searchId !== latest) {
        isNewest = false
        return n
      }
      const m = { ...n, repos, hidden }
      // A picked repository that is gone, or hidden from another session, falls back to all
      if (m.repo !== ALL && !visible(m).includes(m.repo)) m.repo = ALL
      if (m.owner !== ALL && reposIn(m).length === 0) m.owner = ALL
      return m
    })
    return isNewest
  } catch (err) {
    await fail($, `Could not read hidden repositories: ${message(err)}`, searchId)
    return false
  }
}

// GitHub refuses a search with a few hundred repo qualifiers (HTTP 414/502), so a long list is searched in chunks
const CHUNK = 100
const MAX_OPTIONS = 64
const scopeOf = (n: Nav): string[] => (n.repo === ALL ? reposIn(n) : [n.repo])

// The gh flags for the person's choices over one chunk of repositories. Search text goes after "--", so it is
// never read as a flag.
function searchArgv(n: Nav, scope: string[]): string[] {
  const pr = n.kind === 'pr'
  const flags: string[] = []
  if (n.state === 'open' || n.state === 'draft') flags.push('--state', 'open')
  if (n.state === 'closed') flags.push('--state', 'closed')
  if (n.state === 'draft') flags.push('--draft')
  if (n.state === 'merged') flags.push('--merged')
  const who = { anyone: '', assigned: '--assignee', author: '--author', mentions: '--mentions', review: '--review-requested' }[n.who]
  if (who) flags.push(who, '@me')
  if (n.label.trim()) flags.push('--label', n.label.trim())
  // gh's "closed" includes merged pull requests; here Closed means closed without merging
  // One argument per word: gh quotes an argument that holds a space, which turns the search into an exact phrase
  const words = [...n.query.trim().split(/\s+/), pr && n.state === 'closed' ? 'is:unmerged' : ''].filter(Boolean)
  return [
    'gh', 'search', pr ? 'prs' : 'issues',
    ...scope.flatMap(r => ['--repo', r]),
    ...flags,
    '--sort', n.sort, '--limit', String(n.limit),
    '--json', `number,title,repository,url,updatedAt,createdAt,state,author,assignees,labels,commentsCount,body${pr ? ',isDraft' : ''}`,
    ...(words.length ? ['--', ...words] : []),
  ]
}

async function fetchItems($: EngineInterface): Promise<void> {
  const searchId = ++latest
  let asked = await read($, nav)
  // A repository list never read (gh api user/repos failed) is read again, so its error is drawn again instead of
  // an empty answer under the new filter
  if (asked.repos.length === 0) {
    if (!(await fetchRepos($, searchId))) return
    asked = await read($, nav)
  }
  const scope = scopeOf(asked)
  // Nothing in scope (every repository hidden, or none reachable) is an answer, not a wait
  if (scope.length === 0) return drawRows($, searchId, asked, [])
  type Row = {
    number: number; title: string; url: string; updatedAt: string; createdAt: string; state: string; isDraft?: boolean
    author?: { login?: string }; assignees?: { login: string }[]; labels?: { name: string }[]
    commentsCount?: number; body?: string; repository: { nameWithOwner: string }
  }
  const chunks = Array.from({ length: Math.ceil(scope.length / CHUNK) }, (_, i) => scope.slice(i * CHUNK, (i + 1) * CHUNK))
  const rows: Row[] = []
  for (const chunk of chunks) {
    const out = await gh($, searchArgv(asked, chunk), searchId)
    if (out === undefined) return
    try {
      rows.push(...(JSON.parse(out) as Row[]))
    } catch (err) {
      return fail($, `gh answered with something other than JSON: ${message(err)}`, searchId)
    }
  }
  // Chunks are merged in the order gh sorts by, then cut to the page size
  const key = (r: Row): number | string =>
    asked.sort === 'comments' ? r.commentsCount ?? 0 : asked.sort === 'created' ? r.createdAt : r.updatedAt
  if (chunks.length > 1) rows.sort((a, b) => (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0))
  const items: Item[] = rows.slice(0, asked.limit).map(r => ({
    number: r.number, title: clean(r.title), url: r.url, updatedAt: r.updatedAt, createdAt: r.createdAt,
    repo: clean(r.repository.nameWithOwner), state: clean(r.state), isDraft: r.isDraft === true,
    author: clean(r.author?.login ?? '') || 'unknown',
    assignees: (r.assignees ?? []).map(a => clean(a.login)),
    labels: (r.labels ?? []).map(l => clean(l.name)),
    comments: r.commentsCount ?? 0,
    body: httpsOnly(cleanBody(r.body ?? '')).slice(0, 20_000), // a long body is cut to keep state small
  }))
  await drawRows($, searchId, asked, items)
}

// A slow answer, for a choice the person has since changed or overtaken by a newer search, is dropped
async function drawRows($: EngineInterface, searchId: number, asked: Nav, items: Item[]): Promise<void> {
  await update($, nav, n =>
    searchId === latest && choiceOf(n) === choiceOf(asked) ? { ...n, items, error: undefined, fetchedAt: new Date().toISOString() } : n,
  )
}

async function refresh($: EngineInterface): Promise<void> {
  if (await fetchRepos($, ++latest)) await fetchItems($)
}

async function choose($: EngineInterface, pick: Partial<Choice>): Promise<void> {
  await update($, nav, n => {
    const m: Nav = { ...n, ...pick, error: undefined }
    if (pick.owner !== undefined) m.repo = ALL // the repository list changes with the owner
    if (m.kind === 'issue' && (m.state === 'merged' || m.state === 'draft')) m.state = 'open'
    if (m.kind === 'issue' && m.who === 'review') m.who = 'anyone'
    if (pick.limit !== undefined) return m // Show more: keep the rows on screen while the next page loads
    return { ...m, limit: PAGE, items: [], open: undefined, confirm: undefined, fetchedAt: undefined }
  })
  await fetchItems($)
}

// Hide or show one repository, kept in the store so the next session leaves it out too.
// Hiding returns to all repositories, and to all owners when the owner shown has none left.
async function setHidden($: EngineInterface, repo: string, hide: boolean): Promise<void> {
  // Read, change and write the stored list under its version, so a quick second press, or another session's
  // change, is kept. ponytail: five tries; past that the press is reported as not saved.
  let hidden: string[] | undefined
  try {
    for (let i = 0; i < 5 && !hidden; i++) {
      const held = await $.store.get('hidden', { isVersioned: true })
      const now = Array.isArray(held.value) ? held.value.filter((r): r is string => typeof r === 'string') : []
      const wanted = hide ? [...new Set([...now, repo])] : now.filter(r => r !== repo)
      if ((await $.store.set('hidden', wanted, { ifVersion: held.version })).isSet) hidden = wanted
    }
  } catch (err) {
    return fail($, `Could not save hidden repositories: ${message(err)}`)
  }
  if (!hidden) return fail($, 'Could not save hidden repositories: another session kept changing them')
  const saved = hidden
  const n = await read($, nav)
  await update($, nav, m => ({ ...m, hidden: saved }))
  // choose() with an owner also resets the repository to all
  await choose($, hide ? { owner: reposIn({ ...n, hidden }).length > 0 ? n.owner : ALL } : {})
}

async function showHidden($: EngineInterface, showHidden: boolean): Promise<void> {
  await update($, nav, n => ({ ...n, showHidden }))
}

// The outside text shown under a refused row can be accepted for ten minutes; after that Task reads it again.
const CONFIRM_MS = 10 * 60_000
const fresh = (c: Nav['confirm'], now: number): c is NonNullable<Nav['confirm']> =>
  !!c && typeof c.at === 'number' && now - c.at < CONFIRM_MS && Array.isArray(c.outside)
// The row's own kind: an Issues search can still return pull requests (is:pr)
const kindOf = (i: Item): Kind => (/\/pull\/\d+$/.test(i.url) ? 'pr' : 'issue')

// Hands one item to the big-next-job skill through the bundled launcher: repo, kind and number, never its text.
// The launcher reads the item's text, refuses when anyone outside the repository wrote some of it, and saves
// the text it checked for the job. The pane then shows that outside text, and Start anyway passes its digest
// back, so any change since (an edit, a new comment, a new commit) is refused again. Task itself never accepts.
async function launch($: EngineInterface, item: Item, kind: Kind, accepting = false): Promise<void> {
  const id = `${item.repo}#${item.number}`
  const say = (text: string) => update($, nav, n => ({ ...n, launched: { ...n.launched, [id]: clean(text) } }))
  const { confirm } = await read($, nav)
  const accept = accepting && confirm?.id === id && fresh(confirm, await $.clock.now()) ? confirm.digest : ''
  await update($, nav, n => ({ ...n, confirm: undefined }))
  if (accepting && !accept) return void (await say('Not started: Start anyway works once, within ten minutes of the text being shown. Press Task to read it again.'))
  await say('Starting')
  try {
    const ran = await $.process.run(
      ['python3', `${$.plugin.root}/scripts/task-launch`, ...(accept ? ['--accept', accept] : []),
        item.repo, kind, String(item.number)],
      { timeoutMs: 120_000 },
    )
    type Answer = {
      ok: boolean; checkout?: string; worktree?: string; attach?: string; reason?: string; detail?: string; names?: string[]; digest?: string
      outside?: { heading?: unknown; login?: unknown; body?: unknown }[]
    }
    const line = ran.stdout.trim().split('\n').pop() ?? ''
    if (!line.startsWith('{')) return void (await say(ran.stderr.trim() || `launcher exited ${ran.exitCode}`))
    const a = JSON.parse(line) as Answer
    const names = (a.names ?? []).map(clean).filter(Boolean)
    if (a.reason === 'outside_voice' && names.length > 0 && a.digest) {
      const digest = a.digest
      const text = (v: unknown) => (typeof v === 'string' ? v : '')
      const outside = (a.outside ?? []).map(r => ({ heading: clean(text(r.heading)), login: clean(text(r.login)), body: cleanBody(text(r.body)) }))
      const at = await $.clock.now()
      await update($, nav, n => ({ ...n, confirm: { id, digest, at, outside } }))
      return void (await say(`Not started: ${names.join(', ')} wrote here and ${names.length > 1 ? 'have' : 'has'} no write access to ${item.repo}. The job would act on that text unattended. Read it below; Start anyway runs on exactly that text.`))
    }
    await say(a.ok ? `Started in ${a.worktree ?? a.checkout}. Watch: ${a.attach}`: `Not started (${a.reason}): ${a.detail}`)
  } catch (err) {
    await say(`Launcher failed: ${err instanceof Error ? err.message : String(err)}`)
  }
}

async function show($: EngineInterface, open: string | undefined): Promise<void> {
  await update($, nav, n => ({ ...n, open }))
}

async function openPane($: EngineInterface): Promise<void> {
  await $.ui.open({ id: PANE, title: 'GitHub', focus: true })
  void refresh($)
}

async function togglePane($: EngineInterface): Promise<void> {
  const isOpen = (await $.ui.panes()).some(p => p.id === PANE)
  if (isOpen) await $.ui.close({ id: PANE })
  else await openPane($)
}

const age = (iso: string): string => {
  const h = Math.round((Date.now() - Date.parse(iso)) / 3_600_000)
  return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`
}
const stateWord = (i: Item): string =>
  i.state === 'merged' ? 'Merged' : i.state === 'closed' ? 'Closed' : i.isDraft ? 'Draft' : 'Open'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'github', description: 'Toggle the GitHub navigator pane' })
    const started = await next(e)
    $.ui.status(undefined) // an earlier version pinned text here
    void refresh($)
    return started
  })

  on('command.run', { command: 'github' }, async $ => {
    await togglePane($)
    return { text: 'GitHub pane toggled.' }
  })

  // The prompt footer's mode labels (right of the model name on Desktop):
  // a Fraktur 𝔊ℌ plain button toggles the pane, then whatever is beneath: other mods'
  // footers (compact-courier's button) and the engine's own labels, via next(e).
  // (This slot draws no images on Desktop, so no favicon.)
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const { Box, Button } = $.ui.resolve(e)
    const below = await next(e)
    return (
      <Box gap={1}>
        <Button key="open-github" plain dimColor onPress={() => void togglePane($)}>{'\u{1D50A}ℌ'}</Button>
        {below}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Link, Select, Input, Markdown } = $.ui.resolve(e)
    const n = await read($, nav)
    const now = n.confirm ? await $.clock.now() : 0
    const pr = n.kind === 'pr'
    const noun = pr ? 'pull requests' : 'issues'
    const taskButton = (i: Item) =>
      i.state === 'open' && <Button key={`task:${i.repo}#${i.number}`} onPress={() => void launch($, i, kindOf(i))}>Task</Button>
    // The outside text the launcher refused, for the owner to read, and the one button that accepts exactly it
    const outsideText = (i: Item) => {
      const id = `${i.repo}#${i.number}`
      const c = n.confirm
      if (c?.id !== id || !fresh(c, now)) return null
      return (
        <Box key={`outside:${id}`} flexDirection="column">
          {c.outside.flatMap((r, k) => [
            <Text key={`h${k}`} dimColor>{`${r.heading} by ${r.login}`}</Text>,
            <Text key={`b${k}`}>{r.body}</Text>,
          ])}
          <Button key={`accept:${id}`} onPress={() => void launch($, i, kindOf(i), true)}>Start anyway</Button>
        </Box>
      )
    }
    // Desktop's pane draws no dropdowns or search field, so every view starts with the way to the full navigator
    const toNavigator = <Link key="navigator" href={NAVIGATOR} label="Open GitHub Navigator" />

    // Details of one item, in place of the list
    const shown = n.open && n.items.find(i => `${i.repo}#${i.number}` === n.open)
    if (shown) {
      const id = `${shown.repo}#${shown.number}`
      return (
        <Box flexDirection="column">
          {toNavigator}
          <Box alignItems="center" gap={1}>
            <Button key="back" onPress={() => void show($, undefined)}>Back</Button>
            <Link href={shown.url} label="Open on GitHub" />
            {taskButton(shown)}
          </Box>
          <Text dimColor>{id}</Text>
          <Text bold>{shown.title}</Text>
          <Text dimColor>
            {`${stateWord(shown)} · by ${shown.author} · opened ${shown.createdAt.slice(0, 10)} · updated ${age(shown.updatedAt)} ago · ${shown.comments} comments`}
          </Text>
          {shown.assignees.length > 0 && <Text dimColor>{`Assigned: ${shown.assignees.join(', ')}`}</Text>}
          {shown.labels.length > 0 && <Text dimColor>{`Labels: ${shown.labels.join(', ')}`}</Text>}
          {n.launched[id] && <Text>{n.launched[id]}</Text>}
          {outsideText(shown)}
          <Markdown text={shown.body || '_No description._'} />
        </Box>
      )
    }

    // The hidden repositories, each with Show, in place of the list
    if (n.showHidden) {
      return (
        <Box flexDirection="column">
          {toNavigator}
          <Button key="back" onPress={() => void showHidden($, false)}>Back</Button>
          {n.error && <Text color="red">{n.error}</Text>}
          {n.hidden.length === 0 && <Text dimColor>No hidden repositories.</Text>}
          {n.hidden.map(r => (
            <Box key={r} alignItems="center" gap={1}>
              <Text>{r}</Text>
              <Button key={`show:${r}`} onPress={() => void setHidden($, r, false)}>Show</Button>
            </Box>
          ))}
        </Box>
      )
    }

    const shownRepos = visible(n)
    const owners = [...new Set(shownRepos.map(ownerOf))]
      .sort((a, b) => shownRepos.filter(r => ownerOf(r) === b).length - shownRepos.filter(r => ownerOf(r) === a).length)
    const inOwner = reposIn(n)
    // A Select takes at most 64 options, "All" included; the picked repository always stays listed
    const listed = inOwner.slice(0, MAX_OPTIONS - 1)
    if (n.repo !== ALL && !listed.includes(n.repo)) listed[listed.length - 1] = n.repo
    const states: { value: State; label: string }[] = pr
      ? [{ value: 'open', label: 'Open' }, { value: 'draft', label: 'Draft' }, { value: 'merged', label: 'Merged' }, { value: 'closed', label: 'Closed unmerged' }, { value: 'all', label: 'Any state' }]
      : [{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }, { value: 'all', label: 'Any state' }]
    const whos: { value: Who; label: string }[] = [
      { value: 'anyone', label: 'Anyone' }, { value: 'assigned', label: 'Assigned to me' },
      { value: 'author', label: 'Created by me' }, { value: 'mentions', label: 'Mentions me' },
      ...(pr ? [{ value: 'review' as const, label: 'Review requested from me' }] : []),
    ]
    const sorts: { value: Sort; label: string }[] = [
      { value: 'updated', label: 'Recently updated' }, { value: 'created', label: 'Newest' }, { value: 'comments', label: 'Most commented' },
    ]

    return (
      <Box flexDirection="column">
        {toNavigator}
        <Select
          key="owner"
          label="Owner"
          value={n.owner}
          options={[{ value: ALL, label: 'All owners' }, ...owners.map(o => ({ value: o }))]}
          onSelect={v => void choose($, { owner: v })}
        />
        <Box alignItems="center" gap={1}>
          <Select
            key="repo"
            label="Repository"
            value={n.repo}
            options={[
              { value: ALL, label: `All ${inOwner.length} repositories` },
              ...listed.map(r => ({ value: r, label: n.owner === ALL ? r : r.slice(n.owner.length + 1) })),
            ]}
            onSelect={v => void choose($, { repo: v })}
          />
          {n.repo !== ALL && <Button key="hide" onPress={() => void setHidden($, n.repo, true)}>Hide</Button>}
          {n.hidden.length > 0 && <Button key="hidden" onPress={() => void showHidden($, true)}>{`Hidden (${n.hidden.length})`}</Button>}
        </Box>
        {listed.length < inOwner.length && (
          <Text dimColor>{`The list shows ${listed.length} of ${inOwner.length}; pick an owner, or hide some, to see the rest.`}</Text>
        )}
        <Box alignItems="center" gap={1}>
          <Select
            key="kind"
            label="Show"
            value={n.kind}
            options={[{ value: 'issue', label: 'Issues' }, { value: 'pr', label: 'Pull requests' }]}
            onSelect={v => void choose($, { kind: v as Kind })}
          />
          <Select key="state" label="State" value={n.state} options={states} onSelect={v => void choose($, { state: v as State })} />
        </Box>
        <Box alignItems="center" gap={1}>
          <Select key="who" label="Involving" value={n.who} options={whos} onSelect={v => void choose($, { who: v as Who })} />
          <Select key="sort" label="Sort" value={n.sort} options={sorts} onSelect={v => void choose($, { sort: v as Sort })} />
        </Box>
        <Input key="label" label="Label" placeholder="any" value={n.label} submitLabel="filter" onSubmit={v => void choose($, { label: v })} />
        <Input key="query" label="Search" placeholder="words or GitHub qualifiers" value={n.query} submitLabel="search" onSubmit={v => void choose($, { query: v })} />
        <Box alignItems="center" gap={1}>
          <Text dimColor>{n.fetchedAt ? `${n.items.length} ${noun}` : ''}</Text>
          <Button key="refresh" onPress={() => void refresh($)}>Refresh</Button>
        </Box>
        {n.error && <Text color="red">{n.error}</Text>}
        {!n.error && !n.fetchedAt && <Text dimColor>Loading...</Text>}
        {n.fetchedAt && n.items.length === 0 && (
          <Text dimColor>
            {scopeOf(n).length === 0
              ? `No repositories shown${n.hidden.length ? ` (${n.hidden.length} hidden)` : ''}.`
              : `No ${noun} match.`}
          </Text>
        )}
        {n.items.map(i => {
          const id = `${i.repo}#${i.number}`
          return (
            <Box key={id} flexDirection="column">
              <Box gap={1}>
                <Text dimColor>{age(i.updatedAt).padStart(3)}</Text>
                <Link href={i.url} label={`#${i.number} ${i.title}`} />
                {n.repo === ALL && <Text dimColor>{i.repo}</Text>}
                {n.state === 'all' && <Text dimColor>{stateWord(i)}</Text>}
                <Button key={`details:${id}`} onPress={() => void show($, id)}>Details</Button>
                {taskButton(i)}
              </Box>
              {n.launched[id] && <Text dimColor>{n.launched[id]}</Text>}
              {outsideText(i)}
            </Box>
          )
        })}
        {n.items.length >= n.limit && <Button key="more" onPress={() => void choose($, { limit: n.limit + PAGE })}>Show more</Button>}
      </Box>
    )
  })
}
