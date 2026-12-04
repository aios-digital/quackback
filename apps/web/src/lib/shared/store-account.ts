/** A store signs into the portal with a placeholder address and name. */
export const STORE_EMAIL_SUFFIX = '@stores.invalid'
export const STORE_PLACEHOLDER_NAME = 'تاجر'

/** Whether this account is a store that has not chosen a username yet. */
export function needsUsername(email: string, name: string): boolean {
  const given = name.trim()
  return email.endsWith(STORE_EMAIL_SUFFIX) && (given === '' || given === STORE_PLACEHOLDER_NAME)
}
