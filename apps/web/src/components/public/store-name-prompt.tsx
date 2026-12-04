import { useEffect, useState, type FormEvent } from 'react'
import { useIntl } from 'react-intl'
import { useRouter } from '@tanstack/react-router'
import { claimStoreNameFn, updateProfileNameFn } from '@/lib/server/functions/user'
import { needsUsername } from '@/lib/shared/store-account'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

/** Asks a merchant, on a first visit, for the username shown on what they post. */
export function StoreNamePrompt({ name, email }: { name: string; email: string }) {
  const intl = useIntl()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const needsName = needsUsername(email, name)

  // Opened after mount, so the server-rendered page carries no dialog.
  useEffect(() => {
    setOpen(needsName)
  }, [needsName])

  if (!needsName) return null
  const trimmed = value.trim()

  // Skipping still gives a username, so nothing posted shows the placeholder.
  async function skip() {
    setOpen(false)
    try {
      await claimStoreNameFn()
      await router.invalidate()
    } catch {
      // Not saved: the store is asked again on its next visit.
    }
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
      <DialogContent className="sm:max-w-sm" showCloseButton={false}>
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
