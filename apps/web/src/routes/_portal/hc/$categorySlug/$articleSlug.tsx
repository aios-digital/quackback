import { createFileRoute, redirect, notFound } from '@tanstack/react-router'
import { getPublicArticleBySlugFn } from '@/lib/server/functions/help-center'
import { hcArticlePath } from '@/lib/shared/help-center-url'
import type { HelpCenterConfig } from '@/lib/shared/types/settings'
import { helpRedirect } from '@/lib/shared/help-center-url'

/**
 * Legacy `/hc/{categorySlug}/{articleSlug}` → `/hc/{locale}/articles/{urlId}-{slug}`.
 */
export const Route = createFileRoute('/_portal/hc/$categorySlug/$articleSlug')({
  beforeLoad: async ({ params, context }) => {
    const path = `/hc/${params.categorySlug}/${params.articleSlug}`
    const { resolveHelpCenterRedirectFn } =
      await import('@/lib/server/functions/help-center-redirect-rules')
    const target = await resolveHelpCenterRedirectFn({ data: { path } })
    if (target) throw redirect(helpRedirect(target))

    const locale =
      (context.settings?.helpCenterConfig as HelpCenterConfig | undefined)?.locales?.default ?? 'en'
    const article = await getPublicArticleBySlugFn({
      data: { slug: params.articleSlug },
    }).catch(() => null)
    if (!article) throw notFound()
    throw redirect({
      href: hcArticlePath({ locale, urlId: article.urlId, slug: article.slug }),
      statusCode: 301,
    })
  },
})
