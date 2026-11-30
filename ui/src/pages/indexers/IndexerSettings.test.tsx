import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { IndexerSettingsShell } from './IndexerSettings'

// Mock the typed client for the four hub sub-pages (hub, search, history,
// stats). Render-only: every list endpoint resolves empty.
vi.mock('../../api/client', () => ({
  ApiError: class extends Error {},
  client: {
    listIndexers: vi.fn().mockResolvedValue([]),
    listIndexerDefinitions: vi.fn().mockResolvedValue([]),
    listDownloadClients: vi.fn().mockResolvedValue([]),
    indexerStatsSummary: vi.fn().mockResolvedValue({
      active_indexers: 0,
      total_queries: 0,
      total_grabs: 0,
      active_apps: 0,
      series: { queries: [], grabs: [], by_indexer: [] },
    }),
    searchReleases: vi.fn().mockResolvedValue([]),
    searchHistory: vi.fn().mockResolvedValue({ items: [], page: 1, total: 0 }),
    clearSearchHistory: vi.fn().mockResolvedValue({ cleared: 0 }),
  },
}))

// SettingsStub stands in for the real settings routes so the tab-row
// navigation can be asserted from the hub side.
function SettingsStub() {
  const { section } = useParams()
  return <div data-testid="settings-stub">{section}</div>
}

function renderHub(initial = '/indexers') {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <Routes>
        <Route path="/indexers" element={<IndexerSettingsShell />} />
        <Route path="/indexers/stats" element={<IndexerSettingsShell />} />
        <Route path="/search" element={<IndexerSettingsShell />} />
        <Route path="/history" element={<IndexerSettingsShell />} />
        <Route path="/settings/:section" element={<SettingsStub />} />
      </Routes>
    </MemoryRouter>,
  )
}

// #154: the Indexers hub is a first-class Settings tab. The hub keeps its
// own routes (deep links + the rail sub-links still work); the settings tab
// row hosts the hub tab and is active on every hub route.
describe('IndexerSettingsShell (#154)', () => {
  it('renders the hub under the settings tab row with the hub tab active', async () => {
    renderHub('/indexers')
    // The hub content still mounts.
    expect(await screen.findByTestId('idx-hub-title')).toBeInTheDocument()
    // The settings tab row is present (the section tabs come with it) and
    // the Indexers hub tab is the active one.
    expect(screen.getByTestId('settings-nav-general')).toBeInTheDocument()
    const hubTab = screen.getByTestId('settings-nav-indexers-hub')
    expect(hubTab).toHaveAttribute('aria-current', 'page')
  })

  it('each hub route renders its sub-page under the tab row', async () => {
    const routes: [string, string][] = [
      ['/indexers', 'idx-hub-title'],
      ['/search', 'release-search-title'],
      ['/history', 'search-history-title'],
      ['/indexers/stats', 'indexers-stats-title'],
    ]
    for (const [path, testId] of routes) {
      const { unmount } = renderHub(path)
      expect(await screen.findByTestId(testId)).toBeInTheDocument()
      // The tab row hosts the hub tab on every hub route.
      expect(screen.getByTestId('settings-nav-indexers-hub')).toBeInTheDocument()
      unmount()
    }
  })

  it('clicking a settings section tab navigates from the hub', async () => {
    const user = userEvent.setup()
    renderHub('/indexers')
    await screen.findByTestId('idx-hub-title')
    await user.click(screen.getByTestId('settings-nav-general'))
    expect(await screen.findByTestId('settings-stub')).toHaveTextContent('general')
  })
})
