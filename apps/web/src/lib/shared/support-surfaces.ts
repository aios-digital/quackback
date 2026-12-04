/**
 * Visitor-facing support surface gates. Shared by the portal header, portal
 * Support routes, admin preview, and the async settings.support resolvers so
 * the formula cannot drift.
 */

/** `viewerExcluded`: support is limited to segments this viewer is not in. */
type PortalSupportGate = { support?: { enabled?: boolean; viewerExcluded?: boolean } }

/**
 * The settings as one viewer gets them: the chosen segment ids stay on the
 * server, and an excluded viewer is told only that support is not for them.
 */
export function withSupportViewer<T extends { portalConfig?: unknown }>(
  settings: T,
  included: boolean
): T {
  const portal = settings.portalConfig as { support?: Record<string, unknown> } | null | undefined
  if (!portal?.support) return settings
  const { allowedSegmentIds: _serverOnly, ...support } = portal.support
  return {
    ...settings,
    portalConfig: {
      ...portal,
      support: included ? support : { ...support, viewerExcluded: true },
    },
  }
}

/** Signed-in visitors can start a new portal conversation. */
export function isPortalChatStartEnabled(
  flags: { supportInbox?: boolean } | null | undefined,
  portal: PortalSupportGate | null | undefined
): boolean {
  if (portal?.support?.viewerExcluded) return false
  return Boolean(flags?.supportInbox && portal?.support?.enabled === true)
}

/**
 * Whether the portal Support tab (and its routes) are on: tickets-enabled
 * workspaces always list conversation pairs, otherwise the inbox flag plus
 * the explicit portal chats toggle.
 */
export function isPortalSupportSurfaceEnabled(
  flags: { supportTickets?: boolean; supportInbox?: boolean } | null | undefined,
  portal: PortalSupportGate | null | undefined
): boolean {
  if (portal?.support?.viewerExcluded) return false
  return Boolean(flags?.supportTickets || isPortalChatStartEnabled(flags, portal))
}

/**
 * Whether the widget Messages tab is live. Mirrors `isMessengerEnabled`
 * (`supportInbox` + widget master + Messages tab).
 */
export function isWidgetMessengerEnabled(
  flags: { supportInbox?: boolean } | null | undefined,
  widget: { enabled?: boolean; tabs?: { messenger?: boolean } } | null | undefined
): boolean {
  return Boolean(flags?.supportInbox && widget?.enabled && widget?.tabs?.messenger)
}
