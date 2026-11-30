import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { client } from '../../api/client'
import type { GlobalHistoryItem } from '../../api/types'
import { HistoryPanel } from './history-panel'

// #153: History is the History tab of the unified Activity surface. The
// event-type filter became a chip row (the reference filter chips), a sort
// control re-orders the feed client-side, and the feed is paginated with
// the shared pager (the reference page-size control) — all against the
// existing /history endpoint.

vi.mock('../../api/client', () => ({
  client: { listGlobalHistory: vi.fn() },
}))

// Three events, newest first — as the endpoint returns them (distinct
// timestamps so the client-side sort is deterministic).
function feed(): GlobalHistoryItem[] {
  return [
    { kind: 'tv', parent_id: 10, name: 'Severance', event: 'imported', detail: 'imported S01E02', at: '2026-10-11T12:00:00Z' },
    { kind: 'movie', parent_id: 20, name: 'Dune', event: 'search-requested', detail: 'manual search', at: '2026-10-11T11:00:00Z' },
    { kind: 'music', parent_id: 30, name: 'Radiohead', event: 'monitored', detail: 'album monitored', at: '2026-10-11T10:00:00Z' },
  ]
}

function renderPanel() {
  return render(
    <MemoryRouter initialEntries={['/activity/history']}>
      <HistoryPanel />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(client.listGlobalHistory).mockReset()
})

describe('HistoryPanel', () => {
  it('loads the global feed and renders one row per event', async () => {
    vi.mocked(client.listGlobalHistory).mockResolvedValue(feed())
    renderPanel()
    expect(screen.getByText('Loading history…')).toBeInTheDocument()
    await waitFor(() => expect(client.listGlobalHistory).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('Severance')).toBeInTheDocument()
    expect(screen.getByText('Dune')).toBeInTheDocument()
    // Three lifecycle events render as feed rows.
    expect(screen.getAllByTestId(/^history-item-/)).toHaveLength(3)
  })

  it('renders a kind pill per event (the Discover card kind tones)', async () => {
    vi.mocked(client.listGlobalHistory).mockResolvedValue(feed())
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('history-feed')).toBeInTheDocument())
    // KIND_PILL labels: the tv event shows SERIES, the movie event MOVIE.
    expect(screen.getByTestId('history-item-0')).toHaveTextContent('SERIES')
    expect(screen.getByTestId('history-item-1')).toHaveTextContent('MOVIE')
  })

  it('filters by event type via the filter chips and re-queries the API', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listGlobalHistory).mockResolvedValue(feed())
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('history-filter-download')).toBeInTheDocument())
    await user.click(screen.getByTestId('history-filter-download'))
    await waitFor(() =>
      expect(client.listGlobalHistory).toHaveBeenLastCalledWith(
        expect.objectContaining({ event: 'download', limit: 100 }),
      ),
    )
    // The "All" chip clears the event filter.
    await user.click(screen.getByTestId('history-filter-all'))
    await waitFor(() =>
      expect(client.listGlobalHistory).toHaveBeenLastCalledWith(
        expect.objectContaining({ event: undefined, limit: 100 }),
      ),
    )
  })

  it('sends a since date normalised to start-of-day UTC', async () => {
    vi.mocked(client.listGlobalHistory).mockResolvedValue(feed())
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('history-since')).toBeInTheDocument())
    fireEvent.change(screen.getByTestId('history-since'), { target: { value: '2026-10-01' } })
    await waitFor(() =>
      expect(client.listGlobalHistory).toHaveBeenLastCalledWith(
        expect.objectContaining({ since: '2026-10-01T00:00:00Z' }),
      ),
    )
  })

  it('sorts the feed by date via the sort control (client-side)', async () => {
    const user = userEvent.setup()
    // The server returns newest-first: Dune (12:00), then Severance (11:00).
    vi.mocked(client.listGlobalHistory).mockResolvedValue([
      { kind: 'movie', parent_id: 20, name: 'Dune', event: 'imported', detail: '', at: '2026-10-11T12:00:00Z' },
      { kind: 'tv', parent_id: 10, name: 'Severance', event: 'imported', detail: '', at: '2026-10-11T11:00:00Z' },
    ] as GlobalHistoryItem[])
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('history-feed')).toBeInTheDocument())
    const first = () => screen.getByTestId('history-feed').querySelector('[data-testid^="history-item-"]')
    expect(first()?.textContent).toContain('Dune')

    // Flip to oldest → Severance (11:00) leads.
    await user.selectOptions(screen.getByTestId('activity-sort-history'), 'oldest')
    await waitFor(() => expect(first()?.textContent).toContain('Severance'))
  })

  it('paginates the feed with the shared pager and page-size control', async () => {
    const user = userEvent.setup()
    const six = Array.from({ length: 6 }, (_, i) => ({
      kind: 'movie' as const,
      parent_id: 100 + i,
      name: `Title ${i}`,
      event: 'imported',
      detail: '',
      at: `2026-10-11T12:0${i}:00Z`,
    }))
    vi.mocked(client.listGlobalHistory).mockResolvedValue(six)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('history-feed')).toBeInTheDocument())
    // Six events, default page size 25 → one page, pager shows the range.
    expect(screen.getByTestId('activity-pager-history-range')).toHaveTextContent('Showing 1–6 of 6')

    // Drop the page size to 5 → page 1 shows five, Next reveals the sixth.
    await user.selectOptions(screen.getByTestId('activity-pager-history-pagesize'), '5')
    await waitFor(() =>
      expect(screen.getByTestId('activity-pager-history-range')).toHaveTextContent('Showing 1–5 of 6'),
    )
    await user.click(screen.getByTestId('activity-pager-history-next'))
    await waitFor(() =>
      expect(screen.getByTestId('activity-pager-history-range')).toHaveTextContent('Showing 6–6 of 6'),
    )
  })

  it('shows a "No results" empty state with a clear-filters action when filtered', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listGlobalHistory).mockResolvedValue([])
    renderPanel()
    const empty = await screen.findByTestId('history-empty')
    // Unfiltered empty: the friendly copy, no clear action.
    expect(empty).toHaveTextContent('No history yet')
    expect(screen.queryByTestId('activity-empty-clear-history')).not.toBeInTheDocument()

    await user.click(screen.getByTestId('history-filter-imported'))
    await waitFor(() => expect(screen.getByTestId('history-empty')).toHaveTextContent('No results'))
    await user.click(screen.getByTestId('activity-empty-clear-history'))
    // Clearing drops the event filter from the next query.
    await waitFor(() =>
      expect(client.listGlobalHistory).toHaveBeenLastCalledWith(
        expect.objectContaining({ event: undefined, limit: 100 }),
      ),
    )
  })

  it('shows an empty state when there are no events', async () => {
    vi.mocked(client.listGlobalHistory).mockResolvedValue([])
    renderPanel()
    expect(await screen.findByTestId('history-empty')).toBeInTheDocument()
  })

  it('shows an error state with retry on load failure', async () => {
    vi.mocked(client.listGlobalHistory).mockRejectedValue(new Error('boom'))
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('history-error-message')).toBeInTheDocument())
    expect(screen.getByTestId('history-error-message')).toHaveTextContent('boom')
  })
})
