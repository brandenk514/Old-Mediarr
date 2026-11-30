import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { client } from '../../api/client'
import type { BlocklistEntry } from '../../api/types'
import { BlocklistPanel } from './blocklist-panel'

// #153: Blocklist is the Blocklist tab of the unified Activity surface.
// The kind filter became a chip row (the reference filter chips), a sort
// control re-orders the list client-side, the list is paginated with the
// shared pager, and each row carries a kind pill + a "blocked" status pill
// — all against the existing /blocklist endpoint.

vi.mock('../../api/client', () => ({
  client: {
    listBlocklist: vi.fn(),
    unblockRelease: vi.fn(),
  },
}))

function entries(): BlocklistEntry[] {
  return [
    { id: 1, kind: 'tv', parent_id: 10, parent_name: 'Severance', release_title: 'Severance.S01E01.HDTV.x264', indexer: 'nyaa', reason: 'cutoff unmet', album_title: '', quality: '', formats: '', created_at: '2026-10-11T12:00:00Z' },
    { id: 2, kind: 'movie', parent_id: 20, parent_name: 'Dune', release_title: 'Dune.Part.Two.1080p.WEB', indexer: 'rarbg', reason: '', album_title: '', quality: '', formats: '', created_at: '2026-10-11T11:00:00Z' },
  ]
}

function renderPanel() {
  return render(
    <MemoryRouter initialEntries={['/activity/blocklist']}>
      <BlocklistPanel />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(client.listBlocklist).mockReset()
  vi.mocked(client.unblockRelease).mockReset()
})

describe('BlocklistPanel', () => {
  it('loads the blocklist and renders one row per entry', async () => {
    vi.mocked(client.listBlocklist).mockResolvedValue(entries())
    renderPanel()
    expect(screen.getByText('Loading blocklist…')).toBeInTheDocument()
    await waitFor(() => expect(client.listBlocklist).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('Severance.S01E01.HDTV.x264')).toBeInTheDocument()
    expect(screen.getByText('Dune.Part.Two.1080p.WEB')).toBeInTheDocument()
    // The reason column surfaces the auto-block reason; media column shows the parent name.
    expect(screen.getByTestId('blocklist-reason-1')).toHaveTextContent('cutoff unmet')
    expect(screen.getByTestId('blocklist-row-2')).toHaveTextContent('Dune')
  })

  it('renders a kind pill and a "blocked" status pill per row', async () => {
    vi.mocked(client.listBlocklist).mockResolvedValue(entries())
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('blocklist-table')).toBeInTheDocument())
    // KIND_PILL labels (shared with #151) + the semantic blocked tone.
    expect(screen.getByTestId('blocklist-row-1')).toHaveTextContent('SERIES')
    expect(screen.getByTestId('blocklist-row-2')).toHaveTextContent('MOVIE')
    expect(screen.getByTestId('blocklist-status-1')).toHaveTextContent('blocked')
    expect(screen.getByTestId('blocklist-status-2')).toHaveTextContent('blocked')
  })

  it('filters by kind via the filter chips and re-queries the API', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listBlocklist).mockResolvedValue(entries())
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('blocklist-filter-tv')).toBeInTheDocument())
    await user.click(screen.getByTestId('blocklist-filter-tv'))
    await waitFor(() =>
      expect(client.listBlocklist).toHaveBeenLastCalledWith({ kind: 'tv' }),
    )
    // The "All" chip clears the kind filter.
    await user.click(screen.getByTestId('blocklist-filter-all'))
    await waitFor(() =>
      expect(client.listBlocklist).toHaveBeenLastCalledWith({ kind: undefined }),
    )
  })

  it('sorts the list by blocked date via the sort control (client-side)', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listBlocklist).mockResolvedValue(entries())
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('blocklist-table')).toBeInTheDocument())
    const first = () => screen.getByTestId('blocklist-table').querySelector('[data-testid^="blocklist-row-"]')
    // Newest blocked first by default (Severance, 12:00).
    expect(first()?.getAttribute('data-testid')).toBe('blocklist-row-1')
    // Flip to oldest → Dune (11:00) leads.
    await user.selectOptions(screen.getByTestId('activity-sort-blocklist'), 'oldest')
    await waitFor(() => expect(first()?.getAttribute('data-testid')).toBe('blocklist-row-2'))
  })

  it('paginates the list with the shared pager', async () => {
    vi.mocked(client.listBlocklist).mockResolvedValue(entries())
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('blocklist-table')).toBeInTheDocument())
    expect(screen.getByTestId('activity-pager-blocklist-range')).toHaveTextContent('Showing 1–2 of 2')
    // A single page: Previous/Next are disabled.
    expect(screen.getByTestId('activity-pager-blocklist-prev')).toBeDisabled()
    expect(screen.getByTestId('activity-pager-blocklist-next')).toBeDisabled()
  })

  it('unblocks a row via the API and removes it locally', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listBlocklist).mockResolvedValue(entries())
    vi.mocked(client.unblockRelease).mockResolvedValue(undefined as never)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('blocklist-unblock-1')).toBeInTheDocument())
    await user.click(screen.getByTestId('blocklist-unblock-1'))
    await waitFor(() => expect(client.unblockRelease).toHaveBeenCalledWith(1))
    await waitFor(() =>
      expect(screen.queryByText('Severance.S01E01.HDTV.x264')).not.toBeInTheDocument(),
    )
  })

  it('shows a "No results" empty state with a clear-filters action when filtered', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listBlocklist).mockResolvedValue([])
    renderPanel()
    const empty = await screen.findByTestId('blocklist-empty')
    // Unfiltered empty: the friendly copy, no clear action.
    expect(empty).toHaveTextContent('Blocklist is empty')
    expect(screen.queryByTestId('activity-empty-clear-blocklist')).not.toBeInTheDocument()

    await user.click(screen.getByTestId('blocklist-filter-tv'))
    await waitFor(() => expect(screen.getByTestId('blocklist-empty')).toHaveTextContent('No results'))
    await user.click(screen.getByTestId('activity-empty-clear-blocklist'))
    // Clearing drops the kind filter from the next query.
    await waitFor(() =>
      expect(client.listBlocklist).toHaveBeenLastCalledWith({ kind: undefined }),
    )
  })

  it('shows an empty state when there are no entries', async () => {
    vi.mocked(client.listBlocklist).mockResolvedValue([])
    renderPanel()
    expect(await screen.findByTestId('blocklist-empty')).toBeInTheDocument()
  })

  it('shows an error state on load failure', async () => {
    vi.mocked(client.listBlocklist).mockRejectedValue(new Error('boom'))
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('blocklist-error')).toBeInTheDocument())
    expect(screen.getByTestId('blocklist-error')).toHaveTextContent('boom')
  })
})
