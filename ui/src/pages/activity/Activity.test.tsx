import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { client } from '../../api/client'
import { ActivityPage, tabForPathname } from './Activity'

// The Activity surface mounts exactly one panel at a time; every panel
// talks to the client, so the tab-sync tests mock the three list
// endpoints and settle on their empty states.
vi.mock('../../api/client', () => ({
  client: {
    listQueue: vi.fn(),
    queueHistory: vi.fn(),
    grabQueue: vi.fn(),
    removeQueue: vi.fn(),
    listGlobalHistory: vi.fn(),
    listBlocklist: vi.fn(),
    unblockRelease: vi.fn(),
  },
  connectEvents: () => () => undefined,
}))

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ActivityPage />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(client.listQueue).mockReset().mockResolvedValue({ items: [], total: 0, page: 1, page_size: 25 } as never)
  vi.mocked(client.queueHistory).mockReset()
  vi.mocked(client.grabQueue).mockReset()
  vi.mocked(client.removeQueue).mockReset()
  vi.mocked(client.listGlobalHistory).mockReset().mockResolvedValue([] as never)
  vi.mocked(client.listBlocklist).mockReset().mockResolvedValue([] as never)
  vi.mocked(client.unblockRelease).mockReset()
})

describe('tabForPathname', () => {
  it('maps every Activity route (incl. the kept /queue) to its tab', () => {
    expect(tabForPathname('/activity/queue')).toBe('queue')
    expect(tabForPathname('/activity/history')).toBe('history')
    expect(tabForPathname('/activity/blocklist')).toBe('blocklist')
    expect(tabForPathname('/queue')).toBe('queue')
    // Unknown paths (defensive — the router only ever lands on these four)
    // default to the Queue tab.
    expect(tabForPathname('/elsewhere')).toBe('queue')
  })
})

describe('ActivityPage (tab ↔ route sync)', () => {
  it('selects the Queue tab at /activity/queue and renders only the queue panel', async () => {
    renderAt('/activity/queue')
    await waitFor(() => expect(screen.getByTestId('activity-page')).toBeInTheDocument())
    expect(screen.getByTestId('activity-tab-queue')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('activity-tab-history')).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByTestId('activity-tab-blocklist')).toHaveAttribute('aria-selected', 'false')
    // The active panel is mounted; the inactive ones are not.
    expect(screen.getByTestId('queue-controls')).toBeInTheDocument()
    expect(screen.queryByTestId('history-controls')).not.toBeInTheDocument()
    expect(screen.queryByTestId('blocklist-controls')).not.toBeInTheDocument()
  })

  it('selects the History tab at /activity/history', async () => {
    renderAt('/activity/history')
    await waitFor(() => expect(screen.getByTestId('activity-page')).toBeInTheDocument())
    expect(screen.getByTestId('activity-tab-history')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('history-controls')).toBeInTheDocument()
    expect(screen.queryByTestId('queue-controls')).not.toBeInTheDocument()
  })

  it('selects the Blocklist tab at /activity/blocklist', async () => {
    renderAt('/activity/blocklist')
    await waitFor(() => expect(screen.getByTestId('activity-page')).toBeInTheDocument())
    expect(screen.getByTestId('activity-tab-blocklist')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('blocklist-controls')).toBeInTheDocument()
    expect(screen.queryByTestId('queue-controls')).not.toBeInTheDocument()
  })

  it('lands on the Queue tab at the kept /queue route', async () => {
    renderAt('/queue')
    await waitFor(() => expect(screen.getByTestId('activity-page')).toBeInTheDocument())
    expect(screen.getByTestId('activity-tab-queue')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('queue-controls')).toBeInTheDocument()
  })

  it('tabs are links to their routes; clicking a tab switches the active tab', async () => {
    const user = userEvent.setup()
    renderAt('/activity/queue')
    const historyTab = await screen.findByTestId('activity-tab-history')
    // Each tab is a real route link (deep-linkable, like the Wanted tabs).
    expect(historyTab).toHaveAttribute('href', '/activity/history')
    await user.click(historyTab)
    // The History panel is now the mounted one and the tab is selected.
    await waitFor(() => expect(screen.getByTestId('history-controls')).toBeInTheDocument())
    expect(screen.getByTestId('activity-tab-history')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('activity-tab-queue')).toHaveAttribute('aria-selected', 'false')
    expect(screen.queryByTestId('queue-controls')).not.toBeInTheDocument()
  })
})

// #158: the tab row is horizontally scrollable at the 480 tier, and the
// active tab is kept in view (scrollIntoView) on mount and on change.
describe('ActivityPage (active tab kept in view, #158)', () => {
  let scrollIntoView: ReturnType<typeof vi.spyOn>

  // The global setup polyfills the no-op scrollIntoView (jsdom lacks it);
  // the spy replaces it so the scroll behavior is observable.
  beforeEach(() => {
    scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
  })

  afterEach(() => {
    scrollIntoView.mockRestore()
  })

  it('brings the active tab into view on mount and again on tab change', async () => {
    const user = userEvent.setup()
    // Deep-link to the LAST tab: the mount effect must scroll it into view,
    // and clicking another tab must scroll the new active tab.
    renderAt('/activity/blocklist')
    await screen.findByTestId('activity-tab-blocklist')
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1))
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })

    await user.click(screen.getByTestId('activity-tab-queue'))
    await waitFor(() =>
      expect(screen.getByTestId('activity-tab-queue')).toHaveAttribute('aria-selected', 'true'),
    )
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
  })
})
