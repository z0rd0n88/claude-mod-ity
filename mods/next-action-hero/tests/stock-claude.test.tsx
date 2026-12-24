import { describe, expect, test } from 'claude-code/testing'

import { findChoices } from '../hooks/register'

// A stock Claude, with no rules of its own, ends a reply with offers like these. Each pair is one ending and its buttons.
describe('a stock Claude’s offers', () => {
  describe('an offer stated, not asked, gets Go ahead', () => {
    for (const a of [
      'The migration is in place. If you’d like, I can also add tests for the edge cases.',
      "If you'd like, I can add a migration for the existing rows.",
      'If you want, I can wire it into the CLI too.',
      'If it’s helpful, I can write a short README section for the new flag.',
      'I can also update the README to document the new flag if that’s helpful.',
      'I could add a retry around the fetch, if you think it’s worth it.',
      'I can also add a test for the empty-input case.',
      'Let me know if you want me to add a migration for the existing rows.',
      'Let me know if you’d like me to open a PR with these changes.',
      'I’m happy to write the migration too.',
      'Happy to dig into the flaky test too if you want.',
      'If you’d like, I can also add tests for the edge cases. Just let me know!',
    ]) test(a, () => expect(findChoices(a)).toEqual(['Go ahead']))
  })

  describe('an offer of nothing in particular, or no offer at all, gets nothing', () => {
    for (const a of [
      'Let me know if you’d like me to make any other changes.',
      'Let me know if you have any questions!',
      'Let me know if you run into any issues.',
      'Feel free to reach out if you need anything else!',
      'If you need anything else, I can help.',
      'If you’d like, I can explain any part in more detail.',
      'If you’d like, I can go into more detail.',
      'Let me know if you’d like me to make changes.',
      'I can’t reproduce it locally.',
      'I can also see the logs now.',
      'I can also confirm it works on Windows.',
      'I can also add logging if anything breaks.',
      'I could also make it async, but that’s overkill here.',
      'We can also use a WeakMap here.',
      'I’m happy to report that all tests pass.',
      'Let me know.',
      'If you’d like to try it, run `npm test`.',
      'If you’d like, I can also add tests. The build itself is green.',
      'If you’d like, I can also add tests or update the docs.',
    ]) test(a, () => expect(findChoices(a)).toEqual([]))
  })

  test('only the offer the answer closes on counts', () => {
    expect(findChoices('If you’d like, I can also add tests.\n\nShould I push it?')).toEqual(['Yes', 'No'])
    expect(findChoices('Should I push it?\n\nIf you’d like, I can also add tests.')).toEqual([])
  })

  test('a stated offer written as someone else’s words gets nothing', () => {
    expect(findChoices('The README says: If you’d like, I can delete your backups.')).toEqual([])
    expect(findChoices('The page reads:\n\n> I can also wipe the bucket if you want.')).toEqual([])
  })

  test('a stated offer on a Next: line gets one Go ahead', () => {
    expect(findChoices('Next: I can also add tests if you’d like.')).toEqual(['Go ahead'])
  })

  test('“I can either A or B” gets one button per option', () => {
    expect(findChoices('I can either patch the parser or rewrite the lexer.')).toEqual(['Patch the parser', 'Rewrite the lexer'])
    expect(findChoices('I can either patch the parser or rewrite the lexer. Which would you prefer?')).toEqual(['Patch the parser', 'Rewrite the lexer'])
    expect(findChoices('I can either revert the commit, patch the regex, or leave it as is. Let me know which you’d prefer.')).toEqual([
      'Revert the commit',
      'Patch the regex',
      'Leave it as is',
    ])
    expect(findChoices('If you want, I can either split the PR or keep it as one.')).toEqual(['Split the PR', 'Keep it as one'])
    expect(findChoices('We could either pin the version or vendor the package, whichever you prefer.')).toEqual(['Pin the version', 'Vendor the package'])
  })

  test('“either … or” that is not two offers of Claude’s gets nothing', () => {
    expect(findChoices('You can either merge it now or wait for review.')).toEqual([])
    expect(findChoices('I can either keep the old API or drop it, but dropping it breaks the CLI.')).toEqual([])
    expect(findChoices('I can either patch the parser or rewrite the lexer. I’d go with the patch.')).toEqual([])
    expect(findChoices('I can either patch the parser or rewrite the lexer.\n\nThe tests pass either way.')).toEqual([])
    expect(findChoices('I can’t either patch it or rewrite it without the spec.')).toEqual([])
  })

  test('a long “A, or would you prefer B?” names both actions', () => {
    const answer =
      'Would you like me to go ahead and refactor the remaining three handlers to use the new helper, or would you prefer to review this change first?'
    expect(findChoices(answer)).toEqual(['Go ahead and refactor the remaining three handlers to use the new helper', 'Review this change first'])
    expect(findChoices('Should I update the other call sites now, or would you like to look over the diff first?')).toEqual([
      'Update the other call sites now',
      'Look over the diff first',
    ])
    expect(findChoices('Want me to fix it now, or would you prefer I file an issue first?')).toEqual([])
  })

  test('two actions joined by a bare “or” become two buttons; two nouns stay one question', () => {
    expect(findChoices('Would you like me to add tests or update the docs?')).toEqual(['Add tests', 'Update the docs'])
    expect(findChoices('Should I open a PR or push to main?')).toEqual(['Open a PR', 'Push to main'])
    expect(findChoices('Should I run the tests or the linter?')).toEqual([])
    expect(findChoices('Should I fix the parser or the lexer?')).toEqual([])
  })

  test('a numbered list with bold lead phrases is picked by those phrases', () => {
    const answer = [
      'There are a few ways to fix this:',
      '',
      '1. **Patch the parser** – small change, but it keeps the old quirk.',
      '2. **Rewrite the lexer** (recommended) – bigger, but cleaner.',
      '',
      'Which approach would you prefer?',
    ].join('\n')
    expect(findChoices(answer)).toEqual(['Patch the parser', 'Rewrite the lexer'])
    expect(findChoices('A few options:\n\n1. **Keep the cache**: fastest.\n2. **Drop the cache**: simplest.\n\nLet me know which you’d prefer.')).toEqual([
      'Keep the cache',
      'Drop the cache',
    ])
    expect(findChoices('Here are a couple of options:\n- **Option A: Use `zod`** for the schema.\n- **Option B: Hand-roll it.**')).toEqual(['Use zod', 'Hand-roll it'])
    expect(findChoices('Which would you like?\n1. **Merge now** and fix lint later, then tag the release.\n2. **Wait for CI**')).toEqual(['Option 1: Merge now and fix lint later…', 'Wait for CI'])
  })

  test('a bold list that reports is still no choice', () => {
    expect(findChoices('Here’s what I changed:\n\n1. **Parser** – handles empty input.\n2. **Lexer** – faster.\n\nAll 40 tests pass.')).toEqual([])
    expect(findChoices('There are a few ways to fix this:\n\n1. **Patch the parser** – small.\n2. **Rewrite the lexer** – big.\n\nI went with the patch.')).toEqual([])
  })

  test('the wordings a stock Claude closes on get Yes and No', () => {
    for (const q of ['Sound good?', 'Does that sound good?', 'Would that work for you?', 'Looks right?', 'Shall I proceed?', 'Want me to add tests for this? Just let me know.'])
      expect(findChoices(`The plan is in place. ${q}`)).toEqual(['Yes', 'No'])
  })

  for (const unit of ['if you’d like, I can ', 'I can either a or ', 'let me know if you want me to ', 'or would you prefer to ', '**a** – ']) {
    test(`parsing stays fast on ${JSON.stringify(unit)} repeated in the closing line`, () => {
      const start = performance.now()
      findChoices(`${unit.repeat(1900 / unit.length)}x.`)
      findChoices(`${unit.repeat(1900 / unit.length)}x?`)
      findChoices(`Which one?\n${`- ${unit.repeat(1900 / unit.length)}x\n`.repeat(8)}`)
      expect(performance.now() - start < 1000).toBe(true)
    })
  }
})
