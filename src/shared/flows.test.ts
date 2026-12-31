import { describe, expect, it } from 'vitest'

import {
  allSteps,
  type FlowStep,
  insertStep,
  missingIn,
  moveStep,
  placeOf,
  removeStep,
  replaceStep,
} from './flows.js'

const ask = (id: string): FlowStep => ({ id, kind: 'ask', bot: 'scout', prompt: id })
const flow: FlowStep[] = [
  ask('a'),
  { id: 'if', kind: 'decide', question: 'Q?', yes: [ask('b'), ask('c')], no: [] },
  ask('d'),
]
const ids = (steps: readonly FlowStep[]) => allSteps(steps).map((one) => one.id)

describe('a change to the steps of a flow', () => {
  it('puts a step in the main line and inside a way', () => {
    expect(ids(insertStep(flow, ask('x'), 1))).toEqual(['a', 'x', 'if', 'b', 'c', 'd'])
    expect(ids(insertStep(flow, ask('x'), 1, { id: 'if', way: 'yes' }))).toEqual(
      ['a', 'if', 'b', 'x', 'c', 'd'], // prettier-ignore
    )
    expect(ids(insertStep(flow, ask('x'), 0, { id: 'if', way: 'no' }))).toEqual(
      ['a', 'if', 'b', 'c', 'x', 'd'], // prettier-ignore
    )
  })

  it('takes a step out with everything inside it', () => {
    expect(ids(removeStep(flow, 'if'))).toEqual(['a', 'd'])
    expect(ids(removeStep(flow, 'b'))).toEqual(['a', 'if', 'c', 'd'])
  })

  it('moves a step only within its own list', () => {
    expect(ids(moveStep(flow, 'c', -1))).toEqual(['a', 'if', 'c', 'b', 'd'])
    expect(ids(moveStep(flow, 'b', -1))).toEqual(ids(flow))
    expect(ids(moveStep(flow, 'if', 1))).toEqual(['a', 'd', 'if', 'b', 'c'])
    expect(placeOf(flow, 'c')).toEqual({ first: false, last: true })
  })

  it('changes a step inside a way', () => {
    const next = replaceStep(flow, { id: 'c', kind: 'wait', minutes: 5 })
    expect(allSteps(next).find((one) => one.id === 'c')).toMatchObject({ kind: 'wait' })
  })
})

it('says what a step still needs', () => {
  const team = new Set(['scout'])
  expect(missingIn(ask('a'), team)).toBeUndefined()
  expect(missingIn({ ...ask('a'), prompt: ' ' } as FlowStep, team)).toMatch(/Write/)
  expect(missingIn({ id: 't', kind: 'tell', bot: 'gone' }, team)).toMatch(/Choose/)
})
