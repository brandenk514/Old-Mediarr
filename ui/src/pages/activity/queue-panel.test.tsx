import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, client } from '../../api/client'
import type { EventFrame, PageQueueItem, QueueViewItem } from '../../api/types'
import { QueuePanel } from './queue-panel'

// #153: the queue is the Queue tab of the unified Activity surface. The
// panel keeps every behavior of the old dedicated page (server-side
// filter/pagination, live frames, drill-down, grab/remove) and adds the
// shared tab controls: a kind pill per row, a sort control, the
// page-size control, and the "No results" empty state with a clear-filters
// action.

// Capture the callbacks the page wires into connectEvents so a test can push a
// live queue.updated frame and assert the page re-reads the list.
let liveOnEvent: ((f: EventFrame) => void) | null = null
let liveClose = vi.fn()

vi.mock('../../api/client', () => ({
  ApiError: class extends Error {
    status: number
    body: string
    constructor(status: number, body: string) {
      super(body)
      this.status = status
      this.body = body
    }
  },
  client: {
    listQueue: vi.fn(),
    queueHistory: vi.fn(),
    grabQueue: vi.fn(),
    removeQueue: vi.fn(),
  },
  connectEvents: (
    onEvent: (f: EventFrame) => void,
    _onStatus?: (s: 'connecting' | 'open' | 'closed') => void,
  ) => {
    liveOnEvent = onEvent
    liveClose = vi.fn()
    return liveClose
  },
}))

const NOW = '2026-10-11T12:00:00Z'

function item(
  kind: QueueViewItem['kind'],
  parentId: number,
  parentName: string,
  release: string,
  state: QueueViewItem['state'],
  updatedAt: string = NOW,
): QueueViewItem {
  return {
    kind,
    parent_id: parentId,
    parent_name: parentName,
    release_title: release,
    indexer: 'nyaa',
    state,
    progress: state === 'downloading' ? 42 : state === 'complete' ? 100 : 0,
    download_client: state === 'queued' ? '' : 'qBittorrent',
    // L4 music display columns (Lidarr queue row); "" for non-music rows.
    album_title: '',
    quality: '',
    formats: '',
    track_title: '',
    updated_at: updatedAt,
  }
}

function samplePage(): PageQueueItem {
  return {
    items: [
      item('movie', 101, 'Dune', 'Dune.Part.Two.2160p.WEB.x265', 'downloading'),
      item('tv', 201, 'Severance', 'Severance.S01E01.1080p', 'queued'),
      item('music', 301, 'Radiohead', 'In.Rainbows.1994.flac', 'complete'),
    ],
    total: 3,
    page: 1,
    page_size: 25,
  }
}

function renderPanel() {
  return render(
    <MemoryRouter initialEntries={['/activity/queue']}>
      <QueuePanel />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(client.listQueue).mockReset()
  vi.mocked(client.queueHistory).mockReset()
  vi.mocked(client.grabQueue).mockReset()
  vi.mocked(client.removeQueue).mockReset()
  liveOnEvent = null
  liveClose = vi.fn()
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('QueuePanel', () => {
  it('loads the full queue from the v1 API and renders one row per job', async () => {
    vi.mocked(client.listQueue).mockResolvedValue(samplePage() as never)
    renderPanel()

    expect(screen.getByText('Loading queue…')).toBeInTheDocument()
    await waitFor(() =>
      expect(client.listQueue).toHaveBeenCalledWith(
        expect.objectContaining({ page: 1, page_size: 25 }),
      ),
    )

    // Each job renders as a row with its release + media name.
    expect(await screen.findByTestId('queue-row-movie-101')).toHaveTextContent('Dune.Part.Two.2160p.WEB.x265')
    expect(screen.getByTestId('queue-media-movie-101')).toHaveTextContent('Dune')
    expect(screen.getByTestId('queue-row-tv-201')).toHaveTextContent('Severance.S01E01.1080p')
    expect(screen.getByTestId('queue-row-music-301')).toHaveTextContent('In.Rainbows.1994.flac')

    // The job count and the live badge are present.
    expect(screen.getByTestId('queue-count')).toHaveTextContent('3 jobs')
    expect(screen.getByTestId('live-badge')).toBeInTheDocument()
  })

  it('renders a kind pill per row (the Discover card kind tones)', async () => {
    vi.mocked(client.listQueue).mockResolvedValue(samplePage() as never)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-table')).toBeInTheDocument())
    // KIND_PILL labels: MOVIE / SERIES / MUSIC / BOOK (shared with #151).
    expect(screen.getByTestId('queue-row-movie-101')).toHaveTextContent('MOVIE')
    expect(screen.getByTestId('queue-row-tv-201')).toHaveTextContent('SERIES')
    expect(screen.getByTestId('queue-row-music-301')).toHaveTextContent('MUSIC')
  })

  it('renders an empty state when no jobs match', async () => {
    vi.mocked(client.listQueue).mockResolvedValue({ items: [], total: 0, page: 1, page_size: 25 } as never)
    renderPanel()
    expect(await screen.findByTestId('queue-empty')).toBeInTheDocument()
  })

  it('offers a "No results" empty state with a clear-filters action when a filter is active', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listQueue).mockResolvedValue({ items: [], total: 0, page: 1, page_size: 25 } as never)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-empty')).toBeInTheDocument())
    // No filters yet: the friendly empty copy, no clear action.
    expect(screen.queryByTestId('activity-empty-clear-queue')).not.toBeInTheDocument()

    // Activate a state filter → the result is empty because of the filter.
    await user.click(screen.getByTestId('queue-state-queued'))
    await waitFor(() => expect(screen.getByTestId('queue-empty')).toHaveTextContent('No results'))
    const clear = screen.getByTestId('activity-empty-clear-queue')
    await user.click(clear)
    // Clearing drops the filter from the next query.
    await waitFor(() =>
      expect(client.listQueue).toHaveBeenLastCalledWith(expect.objectContaining({ state: undefined })),
    )
  })

  it('shows an error state with retry on load failure', async () => {
    vi.mocked(client.listQueue).mockRejectedValue(new Error('boom'))
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-error')).toBeInTheDocument())
    expect(screen.getByTestId('queue-error-message')).toHaveTextContent('boom')
  })

  it('treats a 401 as an auth-expiry state', async () => {
    vi.mocked(client.listQueue).mockRejectedValue(new ApiError(401, 'authentication expired or invalid'))
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-error')).toBeInTheDocument())
    expect(screen.getByText('Sign in again')).toBeInTheDocument()
  })

  it('passes the kind + state + search filters to the API', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listQueue).mockResolvedValue(samplePage() as never)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-table')).toBeInTheDocument())

    // Filter to the tv kind.
    await user.click(screen.getByTestId('queue-kind-tv'))
    await waitFor(() =>
      expect(client.listQueue).toHaveBeenLastCalledWith(
        expect.objectContaining({ kind: 'tv' }),
      ),
    )

    // Then narrow to queued.
    await user.click(screen.getByTestId('queue-state-queued'))
    await waitFor(() =>
      expect(client.listQueue).toHaveBeenLastCalledWith(
        expect.objectContaining({ kind: 'tv', state: 'queued' }),
      ),
    )

    // Clear the state filter, then search is debounced into `q`.
    await user.click(screen.getByTestId('queue-state-all'))
    await user.type(screen.getByTestId('queue-search'), 'severance')
    await waitFor(() =>
      expect(client.listQueue).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'severance' }),
      ),
    )
  })

  it('sorts the page by updated time (the sort control re-orders client-side)', async () => {
    const user = userEvent.setup()
    // Newest first: Dune (12:00), then Severance (11:00), then Radiohead (10:00).
    const page: PageQueueItem = {
      items: [
        item('movie', 101, 'Dune', 'Dune.Part.Two.2160p.WEB.x265', 'downloading', '2026-10-11T12:00:00Z'),
        item('tv', 201, 'Severance', 'Severance.S01E01.1080p', 'queued', '2026-10-11T11:00:00Z'),
        item('music', 301, 'Radiohead', 'In.Rainbows.1994.flac', 'complete', '2026-10-11T10:00:00Z'),
      ],
      total: 3,
      page: 1,
      page_size: 25,
    }
    vi.mocked(client.listQueue).mockResolvedValue(page as never)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-table')).toBeInTheDocument())
    // Default: most recent first (the server order, newest).
    const rows = () => screen.getByTestId('queue-table').querySelectorAll('[data-testid^="queue-row-"]')
    expect(rows()[0]).toHaveAttribute('data-testid', 'queue-row-movie-101')

    // Flip to oldest → the oldest job leads.
    await user.selectOptions(screen.getByTestId('activity-sort-queue'), 'oldest')
    await waitFor(() => expect(rows()[0]).toHaveAttribute('data-testid', 'queue-row-music-301'))

    // Back to most recent.
    await user.selectOptions(screen.getByTestId('activity-sort-queue'), 'newest')
    await waitFor(() => expect(rows()[0]).toHaveAttribute('data-testid', 'queue-row-movie-101'))
  })

  it('re-queries with the chosen page size (the reference page-size control)', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listQueue).mockResolvedValue(samplePage() as never)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('activity-pager-queue')).toBeInTheDocument())
    await user.selectOptions(screen.getByTestId('activity-pager-queue-pagesize'), '50')
    await waitFor(() =>
      expect(client.listQueue).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, page_size: 50 }),
      ),
    )
  })

  it('expands a row and loads its parent history via the API', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listQueue).mockResolvedValue(samplePage() as never)
    vi.mocked(client.queueHistory).mockResolvedValue([
      { event: 'added', detail: 'movie added to library', at: NOW },
      { event: 'imported', detail: 'imported to /media/movies/Dune', at: NOW },
    ] as never)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-expand-movie-101')).toBeInTheDocument())

    await user.click(screen.getByTestId('queue-expand-movie-101'))
    await waitFor(() =>
      expect(client.queueHistory).toHaveBeenCalledWith('movie', 101, 50),
    )
    // Both history events render in the drill-down panel.
    const panel = await screen.findByTestId('queue-history-movie-101')
    expect(panel).toHaveTextContent('movie added to library')
    expect(panel).toHaveTextContent('imported to /media/movies/Dune')
  })

  it('renders an empty-history note when a parent has no events', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listQueue).mockResolvedValue(samplePage() as never)
    vi.mocked(client.queueHistory).mockResolvedValue([] as never)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-expand-movie-101')).toBeInTheDocument())
    await user.click(screen.getByTestId('queue-expand-movie-101'))
    const panel = await screen.findByTestId('queue-history-movie-101')
    expect(panel).toHaveTextContent('No history for Dune yet.')
  })

  it('re-reads the queue when a live queue.updated frame arrives', async () => {
    let callCount = 0
    vi.mocked(client.listQueue).mockImplementation(async () => {
      callCount += 1
      const p = samplePage()
      // Second read reflects the change the frame announced.
      if (callCount >= 2) p.items = [item('movie', 101, 'Dune', 'Dune.Part.Two.2160p.WEB.x265', 'complete')]
      return p as never
    })
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-row-movie-101')).toBeInTheDocument())

    liveOnEvent?.({
      type: 'queue.updated',
      payload: {
        movie_id: 101,
        queue_id: 1,
        release_title: 'Dune.Part.Two.2160p.WEB.x265',
        indexer: 'idx',
        client: 'qBittorrent',
        state: 'complete',
        progress: 100,
      },
      at: NOW,
    })

    await waitFor(() => expect(client.listQueue).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByTestId('queue-row-movie-101')).toHaveTextContent('complete'))
  })

  it('retries on the refresh button', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listQueue).mockResolvedValue(samplePage() as never)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-refresh')).toBeInTheDocument())
    await user.click(screen.getByTestId('queue-refresh'))
    await waitFor(() => expect(client.listQueue).toHaveBeenCalledTimes(2))
  })

  // ---- P3: client column + Grab/Remove Selected ----

  it('renders the download-client column', async () => {
    vi.mocked(client.listQueue).mockResolvedValue(samplePage() as never)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-table')).toBeInTheDocument())
    expect(screen.getByTestId('queue-client-movie-101')).toHaveTextContent('qBittorrent')
    expect(screen.getByTestId('queue-client-tv-201')).toHaveTextContent('—')
  })

  it('grabs the selected parent via the API', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listQueue).mockResolvedValue(samplePage() as never)
    vi.mocked(client.grabQueue).mockResolvedValue({ grabbed: 1 } as never)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-table')).toBeInTheDocument())
    await user.click(screen.getByTestId('queue-check-movie-101'))
    await user.click(screen.getByTestId('queue-grab'))
    await waitFor(() => expect(client.grabQueue).toHaveBeenCalledWith('movie', 101))
  })

  it('removes the selected parent via the API', async () => {
    const user = userEvent.setup()
    vi.mocked(client.listQueue).mockResolvedValue(samplePage() as never)
    vi.mocked(client.removeQueue).mockResolvedValue({ removed: 1 } as never)
    renderPanel()
    await waitFor(() => expect(screen.getByTestId('queue-table')).toBeInTheDocument())
    await user.click(screen.getByTestId('queue-check-tv-201'))
    await user.click(screen.getByTestId('queue-remove'))
    await waitFor(() => expect(client.removeQueue).toHaveBeenCalledWith('tv', 201))
  })
})
