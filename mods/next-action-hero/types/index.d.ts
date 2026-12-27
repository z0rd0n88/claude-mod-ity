export type Choices = readonly string[]

// What the current turn did that the repo can confirm: files it edited, how its last test run went, whether it pushed.
// 'unknown': the last run was piped (`npm test | tail`), so its exit code is the pipe's, not the tests'.
export type RepoWork = { edited: readonly string[]; tests: 'none' | 'passed' | 'failed' | 'unknown'; pushed: boolean }

// Where the band's choices came from: Claude's reply, the mod's own repo steps, or Haiku's suggestions. Only the drawn label shows it.
export type ChoiceSource = 'claude' | 'repo' | 'haiku'

/** Which pattern in findChoices made a button, 'repo-step' for a step the mod read from the repo, or 'haiku' for Haiku's suggestion. */
export type Rule = 'yes-no' | 'either-or' | 'pick' | 'quoted-reply' | 'next-step' | 'list' | 'stated-offer' | 'either-offer' | 'repo-step' | 'haiku'

/**
 * Why a button was shown: the rule, the sentence of Claude's answer it came from and, for a list, the line that asked. For a
 * repo step or a Haiku suggestion, `source` is the mod's own reason ("the last test run this turn failed"), never Claude's words.
 */
export type Why = { rule: Rule; source: string; ask?: string }

/** One button: the text a click sends, and why it was shown. */
export type Choice = Why & { text: string }

declare module 'claude-code' {
  interface PluginState {
    'next-action-hero': {
      choices: Choices
      source: ChoiceSource
      reasons: readonly Choice[]
      focused: string
      turnId: string
      boxed: boolean
      boxActions: Choices
      work: RepoWork
      suggestCalls: number
      // Why the mod is off for this session, or '' while it works.
      apiGap: string
      // The digits a numbered list of the last reply leaves open.
      keyBlocked: readonly number[]
    }
  }

  interface PluginState {
    // band-toggle's switch, read only: a digit isn't swapped while that mod hides the band.
    'band-toggle': { hidden: boolean }
  }

  interface McpToolInputs {
    // Desktop's next-step box: the app's own tool, which no generated type root declares.
    mcp__ccd_turn__wrap_up: { recap: string; ask?: string; blocked?: boolean; actions?: readonly { label?: string; action?: string }[] }
  }
}
