import { useEffect, useState, useTransition } from 'react'
import { useRouter } from '@tanstack/react-router'
import { RectangleStackIcon } from '@heroicons/react/24/solid'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { EmptyState } from '@/components/shared/empty-state'
import { NewButton } from '@/components/shared/new-button'
import { SettingsCard } from '@/components/admin/settings/settings-card'
import { SettingsPage } from '@/components/admin/settings/settings-page'
import { SettingsList, SettingsListRow } from '@/components/admin/settings/settings-list'
import {
  createProjectFn,
  deleteProjectFn,
  updateProjectFn,
  type ProjectSummary,
} from '@/lib/server/functions/projects'
import {
  PROJECT_SLUG_MAX_LENGTH,
  isReservedProjectSlug,
  isValidProjectSlug,
} from '@/lib/shared/project-slug'
import { toastError } from '@/lib/client/error-notice'
import { errorText } from '@/lib/client/error-text'

const NO_SEGMENT = 'none'

interface SegmentOption {
  id: string
  name: string
}

/** A first guess at the slug from the name; Latin letters and digits only. */
function suggestSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, PROJECT_SLUG_MAX_LENGTH)
}

/** The first thing wrong with a slug, or null. */
export function slugProblem(slug: string): string | null {
  if (!isValidProjectSlug(slug)) {
    return `Use 2 to ${PROJECT_SLUG_MAX_LENGTH} lowercase letters, digits and single hyphens.`
  }
  if (isReservedProjectSlug(slug)) return `"${slug}" is used by the app itself. Pick another.`
  return null
}

interface ProjectDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project: ProjectSummary | null
  segments: SegmentOption[]
  onSaved: () => void
}

function ProjectDialog({ open, onOpenChange, project, segments, onSaved }: ProjectDialogProps) {
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugEdited, setSlugEdited] = useState(false)
  const [description, setDescription] = useState('')
  const [segmentId, setSegmentId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const isEdit = project !== null

  useEffect(() => {
    if (!open) return
    setName(project?.name ?? '')
    setSlug(project?.slug ?? '')
    setSlugEdited(project !== null)
    setDescription(project?.description ?? '')
    setSegmentId(project?.segmentId ?? null)
    setError(null)
  }, [open, project])

  function handleNameChange(next: string) {
    setName(next)
    if (!slugEdited) setSlug(suggestSlug(next))
  }

  async function handleSave() {
    const trimmedName = name.trim()
    const trimmedSlug = slug.trim()
    if (!trimmedName) return setError('Name is required')
    const problem = slugProblem(trimmedSlug)
    if (problem) return setError(problem)

    setIsSaving(true)
    setError(null)
    try {
      if (project) {
        await updateProjectFn({
          data: {
            id: project.id,
            name: trimmedName,
            slug: trimmedSlug,
            description: description.trim() || null,
            segmentId,
          },
        })
      } else {
        await createProjectFn({
          data: {
            name: trimmedName,
            slug: trimmedSlug,
            description: description.trim() || null,
            segmentId,
          },
        })
      }
      onSaved()
      onOpenChange(false)
    } catch (err) {
      setError(errorText(err, 'Failed to save project'))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" aria-describedby="project-dialog-desc">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void handleSave()
          }}
        >
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit project' : 'New project'}</DialogTitle>
            <DialogDescription id="project-dialog-desc">
              A project groups the boards, roadmaps and help center collections of one app.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="project-name">Name</Label>
              <Input
                id="project-name"
                value={name}
                onChange={(event) => handleNameChange(event.target.value)}
                maxLength={100}
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-slug">Address</Label>
              <Input
                id="project-slug"
                value={slug}
                onChange={(event) => {
                  setSlug(event.target.value.toLowerCase())
                  setSlugEdited(true)
                }}
                maxLength={PROJECT_SLUG_MAX_LENGTH}
                dir="ltr"
                placeholder="tajer-pro"
              />
              <p className="text-xs text-muted-foreground">
                The project lives at /{slug || 'address'}/. Changing it breaks links people saved.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="project-description">
                Description <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="project-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={2}
                maxLength={500}
              />
            </div>

            {segments.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="project-segment">
                  Visible to <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Select
                  value={segmentId ?? NO_SEGMENT}
                  onValueChange={(value) => setSegmentId(value === NO_SEGMENT ? null : value)}
                >
                  <SelectTrigger id="project-segment">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_SEGMENT}>Everyone</SelectItem>
                    {segments.map((segment) => (
                      <SelectItem key={segment.id} value={segment.id}>
                        Only the segment: {segment.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving || !name.trim()}>
              {isSaving ? 'Saving…' : isEdit ? 'Save changes' : 'Create project'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface ProjectsSettingsPageProps {
  projects: ProjectSummary[]
  segments: SegmentOption[]
}

export function ProjectsSettingsPage({ projects, segments }: ProjectsSettingsPageProps) {
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<ProjectSummary | null>(null)
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null)

  const refresh = () => startTransition(() => router.invalidate())
  const segmentName = (id: string | null) => segments.find((s) => s.id === id)?.name

  function openCreate() {
    setEditing(null)
    setDialogOpen(true)
  }

  async function move(index: number, delta: -1 | 1) {
    const other = index + delta
    if (other < 0 || other >= projects.length) return
    const order = [...projects]
    ;[order[index], order[other]] = [order[other]!, order[index]!]
    try {
      await Promise.all(
        order.map((project, position) =>
          project.position === position
            ? undefined
            : updateProjectFn({ data: { id: project.id, position } })
        )
      )
      refresh()
    } catch (error) {
      toastError(error, 'Failed to reorder projects')
    }
  }

  async function handleDelete() {
    if (!deleting) return
    try {
      await deleteProjectFn({ data: { id: deleting.id } })
      refresh()
    } catch (error) {
      toastError(error, 'Failed to delete project')
    } finally {
      setDeleting(null)
    }
  }

  return (
    <SettingsPage
      page="/admin/settings/projects"
      actions={projects.length > 0 ? <NewButton noun="project" onClick={openCreate} /> : undefined}
    >
      <SettingsCard flush>
        {projects.length === 0 ? (
          <EmptyState
            size="compact"
            icon={RectangleStackIcon}
            title="No projects yet"
            description="Create one for each app. Boards, roadmaps and help center collections you leave without a project stay in the default project."
            action={<NewButton noun="project" onClick={openCreate} />}
          />
        ) : (
          <SettingsList>
            {projects.map((project, index) => (
              <SettingsListRow
                key={project.id}
                title={project.name}
                badges={
                  project.segmentId ? (
                    <Badge size="sm" variant="secondary">
                      {segmentName(project.segmentId) ?? 'Segment only'}
                    </Badge>
                  ) : undefined
                }
                meta={`/${project.slug}/${project.description ? ` · ${project.description}` : ''}`}
                actions={[
                  {
                    label: 'Edit',
                    onSelect: () => {
                      setEditing(project)
                      setDialogOpen(true)
                    },
                  },
                  ...(index > 0
                    ? [{ label: 'Move up', onSelect: () => void move(index, -1) }]
                    : []),
                  ...(index < projects.length - 1
                    ? [{ label: 'Move down', onSelect: () => void move(index, 1) }]
                    : []),
                  { label: 'Delete', onSelect: () => setDeleting(project), destructive: true },
                ]}
              />
            ))}
          </SettingsList>
        )}
      </SettingsCard>

      <ProjectDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        project={editing}
        segments={segments}
        onSaved={refresh}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={() => setDeleting(null)}
        title="Delete project?"
        description={`"${deleting?.name}" will be removed. A project with boards, roadmaps or help center collections cannot be deleted: move or delete them first.`}
        confirmLabel="Delete project"
        variant="destructive"
        onConfirm={handleDelete}
      />
    </SettingsPage>
  )
}
