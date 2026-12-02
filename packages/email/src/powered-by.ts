import { createContext, createElement, useContext, type ReactNode } from 'react'

/** What the email footer shows: the badge, or a link to the source in its place. */
export interface EmailFooterBranding {
  showBadge: boolean
  /** An https URL offered where the badge was, or null for none. */
  sourceUrl: string | null
}

/** Default on: self-hosted and unset cloud must keep the footer. */
const DEFAULT_BRANDING: EmailFooterBranding = { showBadge: true, sourceUrl: null }
const EmailPoweredByContext = createContext<EmailFooterBranding>(DEFAULT_BRANDING)

export function EmailPoweredByProvider(props: {
  value: boolean
  sourceUrl?: string | null
  children: ReactNode
}) {
  return createElement(
    EmailPoweredByContext.Provider,
    { value: { showBadge: props.value, sourceUrl: props.sourceUrl ?? null } },
    props.children
  )
}

export function useEmailShowPoweredBy(): boolean {
  return useContext(EmailPoweredByContext).showBadge
}

export function useEmailSourceUrl(): string | null {
  return useContext(EmailPoweredByContext).sourceUrl
}

type ResolvedBranding = boolean | EmailFooterBranding

const resolver = {
  current: async (): Promise<ResolvedBranding> => true,
}

/** Installed by the workspace process so each send can read live cloud config. */
export function setEmailPoweredByResolver(fn: () => Promise<ResolvedBranding>): void {
  resolver.current = fn
}

export async function resolveEmailPoweredBy(): Promise<EmailFooterBranding> {
  const resolved = await resolver.current()
  return typeof resolved === 'boolean' ? { showBadge: resolved, sourceUrl: null } : resolved
}
