/**
 * Links built outside the router keep a project's `/<slug>/` prefix: the
 * absolute URLs of emails and notifications, canonical URLs, the sitemap.
 * Without a project they are exactly what they were.
 */
import { describe, expect, it } from 'vitest'
import { allOnPrimary, pageCanonical, sectionUrl } from '../section-links'
import { buildPortalSitemapUrls } from '../portal-sitemap'

const ORIGINS = allOnPrimary('https://portal.example.com')
const NOW = new Date('2026-12-01T00:00:00Z')

describe('sectionUrl', () => {
  it('prefixes the pages of a project', () => {
    expect(sectionUrl('feedback', '/b/ideas/posts/post_1', ORIGINS, 'tajer-pro')).toBe(
      'https://portal.example.com/tajer-pro/b/ideas/posts/post_1'
    )
    expect(sectionUrl('roadmap', '/roadmap', ORIGINS, 'tajer-pro')).toBe(
      'https://portal.example.com/tajer-pro/roadmap'
    )
    expect(sectionUrl('help', '/hc/articles/a/b', ORIGINS, 'tajer-pro')).toBe(
      'https://portal.example.com/tajer-pro/hc/articles/a/b'
    )
  })

  it('is unchanged without a project, and for pages no project owns', () => {
    expect(sectionUrl('feedback', '/b/ideas/posts/post_1', ORIGINS)).toBe(
      'https://portal.example.com/b/ideas/posts/post_1'
    )
    expect(sectionUrl('feedback', '/b/ideas', ORIGINS, null)).toBe(
      'https://portal.example.com/b/ideas'
    )
    expect(sectionUrl('support', '/support/conv_1', ORIGINS, 'tajer-pro')).toBe(
      'https://portal.example.com/support/conv_1'
    )
  })
})

describe('pageCanonical', () => {
  const context = { baseUrl: 'https://portal.example.com' }

  it("keeps the page's project in the canonical URL", () => {
    expect(pageCanonical('roadmap', '/roadmap', { ...context, projectSlug: 'tajer-pro' })).toBe(
      'https://portal.example.com/tajer-pro/roadmap'
    )
    expect(
      pageCanonical('feedback', '/b/ideas/posts/p1', { ...context, projectSlug: 'tajer-pro' })
    ).toBe('https://portal.example.com/tajer-pro/b/ideas/posts/p1')
    expect(pageCanonical('feedback', '/', { ...context, projectSlug: 'tajer-pro' })).toBe(
      'https://portal.example.com/tajer-pro'
    )
  })

  it('is unchanged without a project', () => {
    expect(pageCanonical('roadmap', '/roadmap', context)).toBe('https://portal.example.com/roadmap')
    expect(pageCanonical('roadmap', '/roadmap', { ...context, projectSlug: null })).toBe(
      'https://portal.example.com/roadmap'
    )
  })
})

describe('buildPortalSitemapUrls', () => {
  const base = {
    origins: ORIGINS,
    sections: new Set(['feedback', 'roadmap', 'changelog'] as const),
    flags: { feedback: true, changelog: false },
    changelogEntries: [],
  }

  it("lists a project's posts under its prefix, and each project's home and roadmap", () => {
    const urls = buildPortalSitemapUrls({
      ...base,
      posts: [
        { id: 'post_1', boardSlug: 'ideas', updatedAt: NOW, projectSlug: 'tajer-pro' },
        { id: 'post_2', boardSlug: 'plain', updatedAt: NOW },
      ],
      projectSlugs: ['tajer-pro'],
    }).map((u) => u.loc)
    expect(urls).toContain('https://portal.example.com/tajer-pro/b/ideas/posts/post_1')
    expect(urls).toContain('https://portal.example.com/b/plain/posts/post_2')
    expect(urls).toContain('https://portal.example.com/tajer-pro')
    expect(urls).toContain('https://portal.example.com/tajer-pro/roadmap')
  })

  it('is exactly the old sitemap when there are no projects', () => {
    const urls = buildPortalSitemapUrls({
      ...base,
      posts: [{ id: 'post_2', boardSlug: 'plain', updatedAt: NOW }],
    }).map((u) => u.loc)
    expect(urls).toEqual([
      'https://portal.example.com/',
      'https://portal.example.com/roadmap',
      'https://portal.example.com/b/plain/posts/post_2',
    ])
  })
})
