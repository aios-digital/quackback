import { Checkbox } from '@/components/ui/checkbox'
import { SettingRow } from '@/components/admin/settings/setting-row'
import { useAdminSegments } from '@/lib/client/hooks/use-segments-queries'

/**
 * Limits support to chosen segments. Nothing ticked means everyone; team
 * members are never limited. Enforced on the server (policy/conversation.ts).
 */
export function SupportAudienceRow({
  selected,
  onChange,
  disabled,
}: {
  selected: string[]
  onChange: (next: string[]) => void
  disabled: boolean
}) {
  const { data: segments = [] } = useAdminSegments()
  // A chosen segment that was deleted still limits support, so it stays listed
  // until it is unticked.
  const deleted = selected
    .filter((id) => !segments.some((segment) => segment.id === id))
    .map((id) => ({ id, name: 'Deleted segment' }))
  const rows = [...segments, ...deleted]
  if (rows.length === 0) return null

  return (
    <SettingRow
      label="Who can use support"
      description="Tick segments to limit support to their members. With none ticked, everyone can use it."
      control={
        <div className="space-y-2">
          {rows.map((segment) => (
            <label key={segment.id} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={selected.includes(segment.id)}
                disabled={disabled}
                onCheckedChange={(checked) =>
                  onChange(
                    checked ? [...selected, segment.id] : selected.filter((id) => id !== segment.id)
                  )
                }
              />
              {segment.name}
            </label>
          ))}
        </div>
      }
    />
  )
}
