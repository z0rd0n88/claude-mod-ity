export type Choices = readonly string[]

// What the current turn did that the repo can confirm: files it edited, how its last test run went, whether it pushed.
// 'unknown': the last run was piped (`npm test | tail`), so its exit code is the pipe's, not the tests'.
export type RepoWork = { edited: readonly string[]; tests: 'none' | 'passed' | 'failed' | 'unknown'; pushed: boolean }

// Where the band's choices came from: Claude's reply, or the mod's own repo steps. Only the drawn label shows it.
export type ChoiceSource = 'claude' | 'repo'

declare module 'claude-code' {
  interface PluginState {
    'next-action-hero': { choices: Choices; source: ChoiceSource; turnId: string; boxed: boolean; work: RepoWork }
  }

  interface McpToolInputs {
    // Desktop's next-step box: the app's own tool, which no generated type root declares.
    mcp__ccd_turn__wrap_up: { recap: string; ask?: string; blocked?: boolean; actions?: readonly { label?: string; action?: string }[] }
  }
}
