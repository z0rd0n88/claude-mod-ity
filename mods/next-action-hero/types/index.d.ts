export type Choices = readonly string[]

/** Which pattern in findChoices made a button. */
export type Rule = 'yes-no' | 'either-or' | 'pick' | 'quoted-reply' | 'next-step' | 'list' | 'stated-offer' | 'either-offer'

/** Why a button was shown: the rule, the sentence of Claude's answer it came from and, for a list, the line that asked. */
export type Why = { rule: Rule; source: string; ask?: string }

/** One button: the text a click sends, and why it was shown. */
export type Choice = Why & { text: string }

declare module 'claude-code' {
  interface PluginState {
    'next-action-hero': { choices: Choices; reasons: readonly Choice[]; focused: string; turnId: string; boxed: boolean }
  }

  interface McpToolInputs {
    // Desktop's next-step box: the app's own tool, which no generated type root declares.
    mcp__ccd_turn__wrap_up: { recap: string; ask?: string; blocked?: boolean; actions?: readonly { label?: string; action?: string }[] }
  }
}
