/** Whether the AI agent's name and badge sit on a new support conversation. */
import { describe, expect, it } from 'vitest'
import { assistantFronts } from '../fronting'

describe('assistantFronts', () => {
  it('fronts only while the agent is deployed and answering', () => {
    expect(assistantFronts({ enabled: true, respond: true })).toBe(true)
  })

  it('stays off the conversation while the agent is paused', () => {
    expect(assistantFronts({ enabled: true, respond: false })).toBe(false)
  })

  it('stays off when it is not deployed or not set up', () => {
    expect(assistantFronts({ enabled: false, respond: true })).toBe(false)
    expect(assistantFronts(undefined)).toBe(false)
  })
})
