// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import {
  PROJECT_SLUG_ATTRIBUTE,
  projectSlugFromDocument,
  rewriteFromProject,
  rewriteToProject,
  withProjectPrefix,
} from '../project-rewrite'
import { rewriteInput, rewriteOutput } from '../portal-rewrite'

const at = (path: string) => new URL(`https://portal.example.com${path}`)

describe('rewriteToProject (the prefix is stripped before routing)', () => {
  it.each([
    ['/tajer-pro/b/ideas/posts/1', '/b/ideas/posts/1'],
    ['/tajer-pro/roadmap', '/roadmap'],
    ['/tajer-pro/hc/articles/setup', '/hc/articles/setup'],
    ['/tajer-pro/hc', '/hc'],
    ['/tajer-pro', '/'],
    ['/tajer-pro/', '/'],
  ])('%s is matched as %s', (path, matched) => {
    expect(rewriteToProject(at(path), 'tajer-pro')?.pathname).toBe(matched)
  })

  it('keeps the query and hash', () => {
    expect(rewriteToProject(at('/tajer-pro/b/x?sort=top#c'), 'tajer-pro')?.href).toBe(
      'https://portal.example.com/b/x?sort=top#c'
    )
  })

  it('leaves every route alone when no project is in force (reserved routes, flag off)', () => {
    for (const path of ['/b/ideas', '/roadmap', '/hc/x', '/admin/settings', '/api/health', '/']) {
      expect(rewriteToProject(at(path), null)).toBeUndefined()
    }
  })

  it('leaves a path of another first segment alone, even with a project in force', () => {
    expect(rewriteToProject(at('/tajer-pro-two/b/x'), 'tajer-pro')).toBeUndefined()
    expect(rewriteToProject(at('/other/b/x'), 'tajer-pro')).toBeUndefined()
    expect(rewriteToProject(at('/b/tajer-pro'), 'tajer-pro')).toBeUndefined()
  })

  it('does not change the URL it was given', () => {
    const url = at('/tajer-pro/roadmap')
    rewriteToProject(url, 'tajer-pro')
    expect(url.pathname).toBe('/tajer-pro/roadmap')
  })
})

describe('rewriteFromProject (generated links keep the prefix)', () => {
  it.each([
    ['/b/ideas/posts/1', '/tajer-pro/b/ideas/posts/1'],
    ['/roadmap', '/tajer-pro/roadmap'],
    ['/hc/articles/setup', '/tajer-pro/hc/articles/setup'],
    ['/', '/tajer-pro'],
  ])('%s is shown as %s', (path, shown) => {
    expect(rewriteFromProject(at(path), 'tajer-pro')?.pathname).toBe(shown)
  })

  it('does not prefix the pages every project shares', () => {
    for (const path of [
      '/admin',
      '/api/x',
      '/auth/login',
      '/settings/profile',
      '/u/1',
      '/notifications',
      '/changelog',
      '/status',
      '/support/conv_1',
      '/_serverFn/x',
    ]) {
      expect(rewriteFromProject(at(path), 'tajer-pro')).toBeUndefined()
    }
  })

  it('leaves everything alone with no project (flag off)', () => {
    expect(rewriteFromProject(at('/b/ideas'), null)).toBeUndefined()
    expect(rewriteFromProject(at('/'), null)).toBeUndefined()
  })

  it('is the inverse of rewriteToProject', () => {
    const shown = at('/tajer-pro/b/ideas/posts/1?x=1')
    const matched = rewriteToProject(shown, 'tajer-pro')!
    expect(rewriteFromProject(matched, 'tajer-pro')?.href).toBe(shown.href)
  })
})

describe('withProjectPrefix (links built outside the router)', () => {
  it('prefixes the pages of a project, keeping query and hash', () => {
    expect(withProjectPrefix('/b/ideas/posts/post_1', 'tajer-pro')).toBe(
      '/tajer-pro/b/ideas/posts/post_1'
    )
    expect(withProjectPrefix('/roadmap?x=1#c', 'tajer-pro')).toBe('/tajer-pro/roadmap?x=1#c')
    expect(withProjectPrefix('/hc/articles/a', 'tajer-pro')).toBe('/tajer-pro/hc/articles/a')
    expect(withProjectPrefix('/', 'tajer-pro')).toBe('/tajer-pro')
  })

  it('leaves shared pages and the no-project case alone', () => {
    expect(withProjectPrefix('/settings/profile', 'tajer-pro')).toBe('/settings/profile')
    expect(withProjectPrefix('/admin', 'tajer-pro')).toBe('/admin')
    expect(withProjectPrefix('/b/ideas', null)).toBe('/b/ideas')
    expect(withProjectPrefix('/b/ideas', undefined)).toBe('/b/ideas')
  })
})

describe('the document mark', () => {
  it('reads the slug the server put on <html>, and only a well-formed one', () => {
    document.documentElement.removeAttribute(PROJECT_SLUG_ATTRIBUTE)
    expect(projectSlugFromDocument(document)).toBeNull()
    document.documentElement.setAttribute(PROJECT_SLUG_ATTRIBUTE, 'tajer-pro')
    expect(projectSlugFromDocument(document)).toBe('tajer-pro')
    document.documentElement.setAttribute(PROJECT_SLUG_ATTRIBUTE, '"><script>')
    expect(projectSlugFromDocument(document)).toBeNull()
    document.documentElement.removeAttribute(PROJECT_SLUG_ATTRIBUTE)
  })
})

describe('the portal rewrite (project and section home together)', () => {
  it('with neither, leaves every URL alone', () => {
    expect(rewriteInput(at('/b/x'), null, null)).toBeUndefined()
    expect(rewriteOutput(at('/b/x'), null, null)).toBeUndefined()
  })

  it('strips and writes the project prefix', () => {
    expect(rewriteInput(at('/tajer-pro/roadmap'), 'tajer-pro', null)?.pathname).toBe('/roadmap')
    expect(rewriteOutput(at('/roadmap'), 'tajer-pro', null)?.pathname).toBe('/tajer-pro/roadmap')
  })

  it("shows a section's home at the project's root, and writes it back", () => {
    expect(rewriteInput(at('/tajer-pro'), 'tajer-pro', '/hc')?.pathname).toBe('/hc')
    expect(rewriteOutput(at('/hc'), 'tajer-pro', '/hc')?.pathname).toBe('/tajer-pro')
  })

  it('is the section home rewrite alone when there is no project', () => {
    expect(rewriteInput(at('/'), null, '/hc')?.pathname).toBe('/hc')
    expect(rewriteOutput(at('/hc'), null, '/hc')?.pathname).toBe('/')
  })
})

describe('the input rewrite strips only what the output writes', () => {
  it.each(['/tajer-pro/changelog', '/tajer-pro/admin/settings', '/tajer-pro/settings'])(
    'leaves %s alone',
    async (path) => {
      const { rewriteToProject } = await import('../project-rewrite')
      expect(rewriteToProject(new URL(`https://p.example.com${path}`), 'tajer-pro')).toBeUndefined()
    }
  )
})
