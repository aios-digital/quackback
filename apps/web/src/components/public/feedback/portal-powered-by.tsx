import { FormattedMessage } from 'react-intl'

/**
 * The footer under the portal's filter panel: the "Powered by Quackback" badge,
 * or, when the workspace hides it, a link to the running fork's source in its
 * place. Renders nothing when the badge is hidden and no source is offered.
 */
export function PortalPoweredBy({
  workspaceSlug,
  showBadge = true,
  sourceCodeUrl,
}: {
  workspaceSlug?: string
  showBadge?: boolean
  /** https URL of the source; shown only when the badge is hidden. */
  sourceCodeUrl?: string | null
}) {
  if (!showBadge) {
    if (!sourceCodeUrl) return null
    return (
      <div className="flex justify-center">
        <a
          href={sourceCodeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center text-[11px] font-medium text-muted-foreground hover:text-foreground transition-all px-2.5 py-1 rounded-full bg-muted/50 hover:bg-muted border border-transparent hover:border-border/50"
        >
          <FormattedMessage id="portal.sourceCode.link" defaultMessage="Source code" />
        </a>
      </div>
    )
  }
  return (
    <div className="flex justify-center">
      <a
        href={`https://quackback.io?utm_campaign=${encodeURIComponent(workspaceSlug || 'unknown')}&utm_content=feedback-board&utm_medium=referral&utm_source=powered-by`}
        target="_blank"
        className="group inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-all px-2.5 py-1 rounded-full bg-muted/50 hover:bg-muted border border-transparent hover:border-border/50"
      >
        <img
          src="/logo.png"
          alt=""
          width={14}
          height={14}
          className="-mt-px opacity-60 group-hover:opacity-100 transition-opacity"
        />
        <span>
          <FormattedMessage
            id="portal.feedback.sidebar.poweredBy"
            defaultMessage="Powered by {brand}"
            values={{
              brand: <span className="font-semibold">Quackback</span>,
            }}
          />
        </span>
      </a>
    </div>
  )
}

/**
 * The portal layout's footer: with the badge hidden, the source link is offered
 * on every portal page, not only under the feed's filters.
 */
export function PortalSourceFooter({
  poweredBy,
}: {
  poweredBy: { showBadge: boolean; sourceUrl: string | null } | null | undefined
}) {
  if (!poweredBy || poweredBy.showBadge || !poweredBy.sourceUrl) return null
  return (
    <footer className="py-3">
      <PortalPoweredBy showBadge={false} sourceCodeUrl={poweredBy.sourceUrl} />
    </footer>
  )
}
