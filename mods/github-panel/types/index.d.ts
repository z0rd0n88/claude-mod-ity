export type Kind = 'issue' | 'pr'
/** `merged` and `draft` are pull-request states; on issues they fall back to `open`. */
export type State = 'open' | 'closed' | 'merged' | 'draft' | 'all'
/** `review` (review requested from me) is for pull requests; on issues it falls back to `anyone`. */
export type Who = 'anyone' | 'assigned' | 'author' | 'mentions' | 'review'
export type Sort = 'updated' | 'created' | 'comments'

export type Item = {
  number: number
  title: string
  repo: string
  url: string
  updatedAt: string
  createdAt: string
  /** As `gh search` reports it: open, closed or merged. */
  state: string
  isDraft: boolean
  author: string
  /** The author owns, belongs to or collaborates on the repository; Task starts on one press. */
  trusted: boolean
  assignees: string[]
  labels: string[]
  comments: number
  body: string
}

export type Nav = {
  /** Every repository the account can reach, as "owner/name". */
  repos: string[]
  /** Repositories the person hid: left out of the lists and searches. Kept in `$.store` between sessions. */
  hidden: string[]
  /** The list of hidden repositories is shown instead of the items. */
  showHidden?: boolean
  /** The owner shown; '*' is all of them. */
  owner: string
  /** The repository shown; '*' is all of the owner's. */
  repo: string
  kind: Kind
  state: State
  who: Who
  sort: Sort
  label: string
  /** Search words or GitHub qualifiers, as typed. */
  query: string
  /** How many rows gh is asked for; Show more raises it. */
  limit: number
  items: Item[]
  /** "owner/name#12" of the item whose details are shown instead of the list. */
  open?: string
  /** "owner/name#12" of an outside author's item whose Task was pressed once and waits for a second press. */
  confirm?: string
  error?: string
  fetchedAt?: string
  /** "owner/name#12" -> what the task launcher answered, for this session. */
  launched: Record<string, string>
}

declare module 'claude-code' {
  interface PluginState {
    'github-panel': { nav: Shaped<Nav> }
  }
}
