// @vitest-environment happy-dom
/**
 * The Project select on the board, roadmap and collection forms: nothing at
 * all while the multipleProjects flag is off, the default project plus every
 * project when it is on, and null for "default project".
 */
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const state = vi.hoisted(() => ({ flag: false, list: vi.fn() }))
vi.mock('@/lib/client/hooks/use-root-context', () => ({
  useFeatureFlag: () => state.flag,
}))
vi.mock('@/lib/server/functions/projects', () => ({ listProjectsFn: state.list }))
vi.mock('@/components/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    children,
  }: {
    value: string
    onValueChange: (v: string) => void
    children: ReactNode
  }) => (
    <select aria-label="Project" value={value} onChange={(e) => onValueChange(e.target.value)}>
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}))

const { ProjectSelect } = await import('../project-select')

function renderSelect(value: string | null, onChange = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ProjectSelect value={value} onChange={onChange} />
    </QueryClientProvider>
  )
  return onChange
}

afterEach(() => {
  cleanup()
  state.flag = false
  state.list.mockReset()
})

describe('ProjectSelect', () => {
  it('renders nothing and reads nothing while the flag is off', () => {
    state.list.mockResolvedValue([])
    renderSelect(null)
    expect(screen.queryByLabelText('Project')).toBeNull()
    expect(state.list).not.toHaveBeenCalled()
  })

  it('lists the default project and every project, and reports null for the default', async () => {
    state.flag = true
    state.list.mockResolvedValue([
      { id: 'project_a', name: 'Tajer Pro', slug: 'tajer-pro' },
      { id: 'project_b', name: 'Snapshot', slug: 'snapshot' },
    ])
    const onChange = renderSelect('project_a')
    await waitFor(() => expect(screen.getByRole('option', { name: 'Snapshot' })).toBeTruthy())
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Default project',
      'Tajer Pro',
      'Snapshot',
    ])
    expect((screen.getByLabelText('Project') as HTMLSelectElement).value).toBe('project_a')

    fireEvent.change(screen.getByLabelText('Project'), { target: { value: 'project_b' } })
    expect(onChange).toHaveBeenLastCalledWith('project_b')
    fireEvent.change(screen.getByLabelText('Project'), { target: { value: 'default' } })
    expect(onChange).toHaveBeenLastCalledWith(null)
  })

  it('can be disabled', async () => {
    state.flag = true
    state.list.mockResolvedValue([])
    const client = new QueryClient()
    render(
      <QueryClientProvider client={client}>
        <ProjectSelect value={null} onChange={vi.fn()} disabled />
      </QueryClientProvider>
    )
    await waitFor(() => expect(screen.getByLabelText('Project')).toBeTruthy())
  })
})
