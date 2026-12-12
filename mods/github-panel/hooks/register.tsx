import { atom, read, update } from 'claude-code'
import type { Register, EngineInterface } from 'claude-code'

import type { Item, Kind, Nav, Sort, State, Who } from '../types'

const PANE = 'github'
const ALL = '*'
const PAGE = 30
const nav = atom(
  { plugin: 'github-panel', key: 'nav' } as const,
  {
    repos: [], hidden: [], owner: ALL, repo: ALL, kind: 'issue', state: 'open', who: 'anyone', sort: 'updated',
    label: '', query: '', limit: PAGE, items: [], launched: {},
  } as Nav,
  { shape: 'nav-2' },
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
// Authors whose text an unattended job may read without a second press
const TRUSTED = ['OWNER', 'MEMBER', 'COLLABORATOR']

async function fail($: EngineInterface, ran: { exitCode: number; stderr: string }): Promise<void> {
  await update($, nav, n => ({ ...n, error: clean(ran.stderr) || `gh exited ${ran.exitCode}` }))
}

// Every repository the account can reach: its own, its organizations', and ones it collaborates on.
async function fetchRepos($: EngineInterface): Promise<void> {
  const ran = await $.process.run(['gh', 'api', 'user/repos', '--paginate', '--jq', '.[].full_name'], { timeoutMs: 30_000 })
  if (ran.exitCode !== 0) return fail($, ran)
  const repos = ran.stdout.split('\n').filter(Boolean).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
  const kept = await $.store.get('hidden')
  const hidden = Array.isArray(kept) ? kept.filter((r): r is string => typeof r === 'string') : []
  await update($, nav, n => ({ ...n, repos, hidden }))
}

// The gh flags for the person's choices. Search text goes after "--", so it is never read as a flag.
function searchArgv(n: Nav): string[] {
  const pr = n.kind === 'pr'
  const scope = n.repo === ALL ? reposIn(n) : [n.repo]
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
    '--json', `number,title,repository,url,updatedAt,createdAt,state,author,authorAssociation,assignees,labels,commentsCount,body${pr ? ',isDraft' : ''}`,
    ...(words.length ? ['--', ...words] : []),
  ]
}

async function fetchItems($: EngineInterface): Promise<void> {
  const asked = await read($, nav)
  if (reposIn(asked).length === 0) return
  const ran = await $.process.run(searchArgv(asked), { timeoutMs: 30_000 })
  if (ran.exitCode !== 0) return fail($, ran)
  type Row = {
    number: number; title: string; url: string; updatedAt: string; createdAt: string; state: string; isDraft?: boolean
    author?: { login?: string }; authorAssociation?: string; assignees?: { login: string }[]; labels?: { name: string }[]
    commentsCount?: number; body?: string; repository: { nameWithOwner: string }
  }
  const items: Item[] = (JSON.parse(ran.stdout) as Row[]).map(r => ({
    number: r.number, title: clean(r.title), url: r.url, updatedAt: r.updatedAt, createdAt: r.createdAt,
    repo: clean(r.repository.nameWithOwner), state: clean(r.state), isDraft: r.isDraft === true,
    author: clean(r.author?.login ?? '') || 'unknown',
    trusted: TRUSTED.includes(r.authorAssociation ?? ''),
    assignees: (r.assignees ?? []).map(a => clean(a.login)),
    labels: (r.labels ?? []).map(l => clean(l.name)),
    comments: r.commentsCount ?? 0,
    body: cleanBody(r.body ?? '').slice(0, 20_000), // a long body is cut to keep state small
  }))
  // A slow answer for a choice the person has since changed is dropped
  await update($, nav, n =>
    choiceOf(n) === choiceOf(asked) ? { ...n, items, error: undefined, fetchedAt: new Date().toISOString() } : n,
  )
}

async function refresh($: EngineInterface): Promise<void> {
  await fetchRepos($)
  await fetchItems($)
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
  const n = await read($, nav)
  const hidden = hide ? [...new Set([...n.hidden, repo])] : n.hidden.filter(r => r !== repo)
  await $.store.set('hidden', hidden)
  await update($, nav, m => ({ ...m, hidden }))
  // choose() with an owner also resets the repository to all
  await choose($, hide ? { owner: reposIn({ ...n, hidden }).length > 0 ? n.owner : ALL } : {})
}

async function showHidden($: EngineInterface, showHidden: boolean): Promise<void> {
  await update($, nav, n => ({ ...n, showHidden }))
}

// Who wrote comments (and, on a pull request, reviews and review comments) without owning, belonging to or
// collaborating on the repository. A list that cannot be read counts as an outside voice: fail closed.
async function outsideVoices($: EngineInterface, item: Item, kind: Kind): Promise<string[]> {
  const at = `repos/${item.repo}`
  const lists = [`${at}/issues/${item.number}/comments`]
  if (kind === 'pr') lists.push(`${at}/pulls/${item.number}/reviews`, `${at}/pulls/${item.number}/comments`)
  const names: string[] = []
  for (const list of lists) {
    const ran = await $.process.run(
      ['gh', 'api', list, '--paginate', '--jq', '.[] | "\\(.author_association)\\t\\(.user.login)"'],
      { timeoutMs: 30_000 },
    )
    if (ran.exitCode !== 0) return ['someone whose comments could not be read']
    for (const line of ran.stdout.split('\n').filter(Boolean)) {
      const [association = '', login = 'unknown'] = line.split('\t')
      if (!TRUSTED.includes(association)) names.push(clean(login))
    }
  }
  return names
}

// Hands one item to the big-next-job skill through the bundled launcher: repo, kind and number, never its text.
async function launch($: EngineInterface, item: Item, kind: Kind): Promise<void> {
  const id = `${item.repo}#${item.number}`
  const say = (text: string) => update($, nav, n => ({ ...n, launched: { ...n.launched, [id]: clean(text) } }))
  // The job reads the item unattended: its body, its comments and, on a pull request, its reviews.
  // Text from anyone outside the repository takes a second, deliberate press.
  if ((await read($, nav)).confirm !== id) {
    const names = [...new Set([...(item.trusted ? [] : [item.author]), ...(await outsideVoices($, item, kind))])]
    if (names.length > 0) {
      await update($, nav, n => ({ ...n, confirm: id }))
      return void (await say(`Not started: ${names.join(', ')} wrote here and ${names.length > 1 ? 'are not collaborators' : 'is not a collaborator'} on ${item.repo}. The job would act on that text unattended. Press Task again to start anyway.`))
    }
  }
  await update($, nav, n => ({ ...n, confirm: undefined }))
  await say('Starting')
  try {
    const ran = await $.process.run(
      ['python3', `${$.plugin.root}/scripts/task-launch`, item.repo, kind, String(item.number)],
      { timeoutMs: 120_000 },
    )
    type Answer = { ok: boolean; checkout?: string; attach?: string; reason?: string; detail?: string }
    const line = ran.stdout.trim().split('\n').pop() ?? ''
    if (!line.startsWith('{')) return void (await say(ran.stderr.trim() || `launcher exited ${ran.exitCode}`))
    const a = JSON.parse(line) as Answer
    await say(a.ok ? `Started in ${a.checkout}. Watch: ${a.attach}` : `Not started (${a.reason}): ${a.detail}`)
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
    const pr = n.kind === 'pr'
    const noun = pr ? 'pull requests' : 'issues'
    const taskButton = (i: Item) =>
      i.state === 'open' && <Button key={`task:${i.repo}#${i.number}`} onPress={() => void launch($, i, n.kind)}>Task</Button>

    // Details of one item, in place of the list
    const shown = n.open && n.items.find(i => `${i.repo}#${i.number}` === n.open)
    if (shown) {
      const id = `${shown.repo}#${shown.number}`
      return (
        <Box flexDirection="column">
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
          <Markdown text={shown.body || '_No description._'} />
        </Box>
      )
    }

    // The hidden repositories, each with Show, in place of the list
    if (n.showHidden) {
      return (
        <Box flexDirection="column">
          <Button key="back" onPress={() => void showHidden($, false)}>Back</Button>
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
              ...inOwner.map(r => ({ value: r, label: n.owner === ALL ? r : r.slice(n.owner.length + 1) })),
            ]}
            onSelect={v => void choose($, { repo: v })}
          />
          {n.repo !== ALL && <Button key="hide" onPress={() => void setHidden($, n.repo, true)}>Hide</Button>}
          {n.hidden.length > 0 && <Button key="hidden" onPress={() => void showHidden($, true)}>{`Hidden (${n.hidden.length})`}</Button>}
        </Box>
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
        {n.fetchedAt && n.items.length === 0 && <Text dimColor>No {noun} match.</Text>}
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
            </Box>
          )
        })}
        {n.items.length >= n.limit && <Button key="more" onPress={() => void choose($, { limit: n.limit + PAGE })}>Show more</Button>}
      </Box>
    )
  })
}
