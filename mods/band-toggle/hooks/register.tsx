import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

const hidden = atom({ plugin: 'band-toggle', key: 'hidden' } as const, false)

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'band-toggle', description: "Hide or show every mod's panel above the prompt" })
    return next(e)
  })

  on('command.run', { command: 'band-toggle' }, async $ => {
    const isHidden = !(await read($, hidden))
    await update($, hidden, () => isHidden)
    return { text: isHidden ? 'Panels above the prompt are hidden.' : 'Panels above the prompt are shown.' }
  })

  // The band's rows once every mod has drawn its own. The mods still run; their rows are only left out of the stack.
  // A survey keeps the band, as the person is being asked something.
  on('ui.render', { component: 'AbovePromptList' }, async ($, e, next) => {
    if (e.props.hasSurvey || !(await read($, hidden))) return next(e)
    return next({ ...e, props: { ...e.props, rows: [] } })
  })

  // Prompt footer. Not in the band, or it would hide itself.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const { Box, Button } = $.ui.resolve(e)
    const below = await next(e)
    return (
      <Box gap={1}>
        <Button key="band" plain dimColor onPress={() => void update($, hidden, v => !v).catch(() => $.ui.toast('band-toggle could not switch the panels'))}>
          👀
        </Button>
        {below}
      </Box>
    )
  })
}
