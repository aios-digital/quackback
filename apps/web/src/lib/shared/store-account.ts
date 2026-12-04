/** A store signs into the portal with a placeholder address and name. */
const STORE_EMAIL_SUFFIX = '@stores.invalid'
const PLACEHOLDER_NAME = 'تاجر'

/** Whether this account is a store that has not chosen a username yet. */
export function needsUsername(email: string, name: string): boolean {
  const given = name.trim()
  return email.endsWith(STORE_EMAIL_SUFFIX) && (given === '' || given === PLACEHOLDER_NAME)
}
