/**
 * Whether the AI agent signs the greeting and heads a new conversation. A
 * paused agent answers nothing, so naming it there would promise a reply from
 * software that will not send one.
 */
export function assistantFronts(deployment?: { enabled?: boolean; respond?: boolean }): boolean {
  return Boolean(deployment?.enabled && deployment.respond)
}
