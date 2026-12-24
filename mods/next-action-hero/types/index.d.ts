export type Choices = readonly string[]

// What the current turn did that the repo can confirm: files it edited, how its last test run went, whether it pushed.
export type RepoWork = { edited: readonly string[]; tests: 'none' | 'passed' | 'failed'; pushed: boolean }

declare module 'claude-code' {
  interface PluginState {
    'next-action-hero': { choices: Choices; turnId: string; boxed: boolean; work: RepoWork }
  }

  interface McpToolInputs {
    // Desktop's next-step box: the app's own tool, which no generated type root declares.
    mcp__ccd_turn__wrap_up: { recap: string; ask?: string; blocked?: boolean; actions?: readonly { label?: string; action?: string }[] }
  }
}
