import { useEffect, useState, type FormEvent } from 'react'
import { useIntl } from 'react-intl'
import { useRouter } from '@tanstack/react-router'
import { updateProfileNameFn } from '@/lib/server/functions/user'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

/** A store signs in with no name of its own: this placeholder address and name. */
const STORE_EMAIL_SUFFIX = '@stores.invalid'
const PLACEHOLDER_NAME = 'تاجر'
const skippedKey = (email: string) => `store-name-skipped:${email}`

function wasSkipped(email: string): boolean {
  try {
    return localStorage.getItem(skippedKey(email)) !== null
  } catch {
    return false
  }
}

function rememberSkipped(email: string): void {
  try {
    localStorage.setItem(skippedKey(email), '1')
  } catch {
    // Storage can be blocked; the store is simply asked again next time.
  }
}

/** Asks a merchant, on a first visit, for the username shown on what they post. */
export function StoreNamePrompt({ name, email }: { name: string; email: string }) {
  const intl = useIntl()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const needsName = email.endsWith(STORE_EMAIL_SUFFIX) && name === PLACEHOLDER_NAME

  // Decided after mount: the server cannot read what this browser skipped.
  useEffect(() => {
    setOpen(needsName && !wasSkipped(email))
  }, [needsName, email])

  if (!needsName) return null
  const trimmed = value.trim()

  function skip() {
    rememberSkipped(email)
    setOpen(false)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (trimmed.length < 2) return
    setSaving(true)
    setFailed(false)
    try {
      await updateProfileNameFn({ data: { name: trimmed } })
      setOpen(false)
      await router.invalidate()
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const title = intl.formatMessage({
    id: 'portal.storeName.title',
    defaultMessage: 'Choose a username',
  })

  return (
    <Dialog open={open} onOpenChange={(next) => !next && skip()}>
      <DialogContent className="sm:max-w-sm">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {intl.formatMessage({
            id: 'portal.storeName.description',
            defaultMessage: 'This name shows on your suggestions and comments.',
          })}
        </DialogDescription>
        <form onSubmit={save} className="space-y-3">
          <Input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            maxLength={100}
            aria-label={title}
          />
          {failed && (
            <p role="alert" className="text-sm text-destructive">
              {intl.formatMessage({
                id: 'portal.storeName.failed',
                defaultMessage: 'The name was not saved. Please try again.',
              })}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={skip}>
              {intl.formatMessage({ id: 'portal.storeName.later', defaultMessage: 'Later' })}
            </Button>
            <Button type="submit" disabled={saving || trimmed.length < 2}>
              {intl.formatMessage({ id: 'portal.storeName.save', defaultMessage: 'Save' })}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
