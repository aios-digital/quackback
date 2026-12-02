// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'

const created = vi.hoisted(() => [] as unknown[])

vi.mock('@/lib/server/functions/admin', () => ({ listSegmentsFn: vi.fn(async () => []) }))
vi.mock('@/lib/client/queries/help-center', () => ({
  helpCenterQueries: {
    categories: () => ({ queryKey: ['hc', 'categories'], queryFn: async () => [] }),
  },
}))
vi.mock('@/lib/client/mutations/help-center', () => {
  const mutation = () => ({
    isPending: false,
    mutateAsync: async (input: unknown) => {
      created.push(input)
      return { id: 'kb_category_1' }
    },
  })
  return { useCreateCategory: mutation, useUpdateCategory: mutation }
})

// The project select reads the feature flag and the project list; a stub stands in for it.
vi.mock('@/components/admin/settings/projects/project-select', () => ({
  ProjectSelect: ({
    value,
    onChange,
  }: {
    value: string | null | undefined
    onChange: (projectId: string | null) => void
  }) => (
    <button type="button" onClick={() => onChange('project_b')}>
      {`project:${value ?? 'default'}`}
    </button>
  ),
}))

import { CategoryFormDialog } from '../category-form-dialog'

afterEach(() => {
  cleanup()
  created.length = 0
})

it('creates the category without submitting the article form it sits in', async () => {
  const outerSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
  const onCreated = vi.fn()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <form onSubmit={outerSubmit}>
        <CategoryFormDialog open onOpenChange={() => {}} onCreated={onCreated} />
      </form>
    </QueryClientProvider>
  )

  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Name'), 'Billing')
  await user.keyboard('{Enter}')

  await waitFor(() => expect(onCreated).toHaveBeenCalledWith('kb_category_1'))
  expect(created).toHaveLength(1)
  expect(outerSubmit).not.toHaveBeenCalled()
})

const existing = {
  id: 'kb_category_1' as never,
  name: 'Billing',
  description: null,
  icon: null,
  isPublic: true,
  segmentIds: [],
  parentId: null,
  projectId: 'project_a',
}

function renderEdit(initialValues: typeof existing) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <CategoryFormDialog open onOpenChange={() => {}} initialValues={initialValues} />
    </QueryClientProvider>
  )
}

it('saves the project of a top-level collection with the other fields', async () => {
  renderEdit(existing)
  fireEvent.click(await screen.findByRole('button', { name: 'project:project_a' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(created).toHaveLength(1))
  expect(created[0]).toMatchObject({ id: 'kb_category_1', parentId: null, projectId: 'project_b' })
})

it('leaves the project out for a collection under a parent: the parent decides', async () => {
  renderEdit({ ...existing, parentId: 'kb_category_9' as never })
  await screen.findByLabelText('Name')
  expect(screen.queryByRole('button', { name: /^project:/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(created).toHaveLength(1))
  expect(created[0]).not.toHaveProperty('projectId')
})
