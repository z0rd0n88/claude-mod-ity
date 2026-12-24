export type Choices = readonly string[]

declare module 'claude-code' {
  interface PluginState {
    'next-action-hero': { choices: Choices; turnId: string; boxed: boolean; suggestedFor: string; waitingFor: string; suggestCalls: number }
  }

  interface McpToolInputs {
    // Desktop's next-step box: the app's own tool, which no generated type root declares.
    mcp__ccd_turn__wrap_up: { recap: string; ask?: string; blocked?: boolean; actions?: readonly { label?: string; action?: string }[] }
  }
}
