import { describe, expect, it } from 'vitest'
import { projectSwitchHref, sectionOfPath } from '../project-switcher'

const all = { boards: true, roadmap: true, helpCenter: true }
const target = (sections = all) => ({ slug: 'snapshot', sections })

describe('sectionOfPath', () => {
  it.each([
    ['/', 'tajer-pro', 'feedback'],
    ['/tajer-pro', 'tajer-pro', 'feedback'],
    ['/b/ideas/posts/p_1', 'tajer-pro', 'feedback'],
    ['/tajer-pro/b/ideas/posts/p_1', 'tajer-pro', 'feedback'],
    ['/roadmap', null, 'roadmap'],
    ['/tajer-pro/roadmap', 'tajer-pro', 'roadmap'],
    ['/hc/articles/x', 'tajer-pro', 'helpCenter'],
    ['/tajer-pro/hc', 'tajer-pro', 'helpCenter'],
    ['/changelog', 'tajer-pro', null],
    ['/settings/profile', null, null],
  ])('%s (project %s) is %s', (path, slug, expected) => {
    expect(sectionOfPath(path, slug)).toBe(expected)
  })
})

describe('projectSwitchHref', () => {
  it('keeps the section the visitor is in', () => {
    expect(projectSwitchHref('/roadmap', 'tajer-pro', target())).toBe('/snapshot/roadmap')
    expect(projectSwitchHref('/tajer-pro/hc/articles/x', 'tajer-pro', target())).toBe(
      '/snapshot/hc'
    )
    expect(projectSwitchHref('/b/ideas/posts/p_1', 'tajer-pro', target())).toBe('/snapshot')
  })

  it('falls back to the project home when the section is empty there', () => {
    const none = { boards: false, roadmap: false, helpCenter: false }
    expect(projectSwitchHref('/roadmap', 'tajer-pro', target(none))).toBe('/snapshot')
    expect(projectSwitchHref('/hc', null, target({ ...all, helpCenter: false }))).toBe('/snapshot')
  })

  it('goes to the home from a page that is not a project section', () => {
    expect(projectSwitchHref('/changelog', 'tajer-pro', target())).toBe('/snapshot')
    expect(projectSwitchHref('/', null, target())).toBe('/snapshot')
  })
})
