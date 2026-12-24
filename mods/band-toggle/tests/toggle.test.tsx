import { describe, expect, test } from 'claude-code/testing'
import type { RenderElement } from 'claude-code'

const FOOTER = { component: 'SessionMode', props: { modes: ['focus'] } } as const
const BAND = {
  component: 'AbovePromptList',
  props: {
    rows: [{ plugin: 'other', tree: { type: 'Text', props: {}, children: ['other panel'] } as RenderElement }],
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 20,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 20 },
    view: {} as { agentId?: string },
  },
} as const

describe('band-toggle', () => {
  test('the button and the command hide the band rows and bring them back', async ($, on) => {
    // Beneath the mod: the engine footer. The band needs no stand-in, as the test kit stacks the rows itself.
    on('ui.render', (_, e) => {
      const { Text } = _.ui.resolve(e)
      return <Text key="engine">focus</Text>
    })

    const footer = await $.ui.mount({ plugin: 'band-toggle', surface: 'desktop', ...FOOTER })
    const band = await $.ui.mount({ plugin: 'band-toggle', surface: 'desktop', ...BAND })
    expect(await band.find({ type: 'Text', text: /other panel/ })).toBeDefined()
    expect(await footer.find({ type: 'Text', text: /focus/ })).toBeDefined()

    expect(await footer.find({ type: 'Button', key: 'band', text: '👀' })).toBeDefined()

    await footer.press({ key: 'band' })
    expect(await band.find({ type: 'Text', text: /other panel/ })).toBeUndefined()

    // A survey keeps the band as it is, hidden or not
    await band.redraw({ ...BAND.props, hasSurvey: true })
    expect(await band.find({ type: 'Text', text: /other panel/ })).toBeDefined()
    await band.redraw(BAND.props)
    expect(await band.find({ type: 'Text', text: /other panel/ })).toBeUndefined()

    await $.command.run({ command: 'band-toggle', args: '' } as Parameters<typeof $.command.run>[0])
    expect(await band.find({ type: 'Text', text: /other panel/ })).toBeDefined()
  })
})
