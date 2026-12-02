import { useQuery } from '@tanstack/react-query'
import { adminQueries } from '@/lib/client/queries/admin'
import { useFeatureFlag } from '@/lib/client/hooks/use-root-context'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/** The select's value for "no project": a board, roadmap or collection of the default project. */
const DEFAULT_PROJECT = 'default'

interface ProjectSelectProps {
  /** The project id, or null for the default project. */
  value: string | null | undefined
  onChange: (projectId: string | null) => void
  disabled?: boolean
  id?: string
}

/**
 * Which project a board, roadmap or help center collection belongs to. It is
 * not rendered at all while the multipleProjects flag is off, and the project
 * list is not read either.
 */
export function ProjectSelect({
  value,
  onChange,
  disabled,
  id = 'project-select',
}: ProjectSelectProps) {
  const enabled = useFeatureFlag('multipleProjects')
  const { data: projects = [] } = useQuery({ ...adminQueries.projects(), enabled })
  if (!enabled) return null

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Project</Label>
      <Select
        value={value ?? DEFAULT_PROJECT}
        onValueChange={(next) => onChange(next === DEFAULT_PROJECT ? null : next)}
        disabled={disabled}
      >
        <SelectTrigger id={id} aria-label="Project">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={DEFAULT_PROJECT}>Default project</SelectItem>
          {projects.map((project) => (
            <SelectItem key={project.id} value={project.id}>
              {project.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
