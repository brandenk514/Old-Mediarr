import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { SettingsShell, SETTINGS_SECTIONS } from './SettingsShell'

// Mock the client so the dispatched section components don't hit the network.
// getSettingsSection returns a shape-matched document per slug — the real
// server merges stored values over section defaults, so the mocks mirror a
// fresh-install response.
vi.mock('../../api/client', () => ({
  client: {
    // Prowlarr PR5: the PLURAL download-client list (one row per saved client).
    listDownloadClients: vi.fn().mockResolvedValue([]),
    getLibraryOverrides: vi.fn().mockResolvedValue({
      movie: { path: '', quality_profile: '', checksum_verify: null },
      tv: { path: '', quality_profile: '', checksum_verify: null },
      music: { path: '', quality_profile: '', checksum_verify: null },
      book: { path: '', quality_profile: '', checksum_verify: null },
    }),
    listIndexers: vi.fn().mockResolvedValue([]),
    // Prowlarr PR4: the new dedicated-endpoint sections.
    listNotifications: vi.fn().mockResolvedValue([]),
    listIndexerProxies: vi.fn().mockResolvedValue([]),
    listRootFolders: vi.fn().mockResolvedValue([]),
    getProfiles: vi.fn().mockResolvedValue({ profiles: [], default: '' }),
    getSettingsSection: vi.fn(async (section: string) => {
      switch (section) {
        case 'general':
          return {
            host: '0.0.0.0',
            port: 8080,
            base_url: '',
            ssl: false,
            auth_enabled: true,
            auth_pinning: true,
          }
        case 'ui':
          return { default_view: 'dashboard', date_format: 'YYYY-MM-DD', time_format: '24h', items_per_page: 50 }
        case 'quality':
          return {
            levels: [
              { id: 1, name: 'SD', source: 'web', resolution: '480p', size_limit_mb: 0 },
              { id: 2, name: '720p', source: 'web', resolution: '720p', size_limit_mb: 0 },
            ],
          }
        case 'profiles':
          return {
            profiles: [
              { id: 1, name: 'Default', cutoff: 2, items: [{ quality: 1, approved: true }, { quality: 2, approved: false }] },
            ],
          }
        case 'tags':
          return { tags: [{ id: 1, label: 'family', description: 'Family TV' }] }
        case 'media-management':
          return {
            naming: {
              series: 'Series',
              episode: 'Episode',
              movie: 'Movie',
              album: 'Album',
              track: 'Track',
              author: 'Author',
              title: 'Title',
            },
            file_management: {
              min_file_age_hours: 0,
              remove_empty_dirs: true,
              import_extra_files: false,
              rename_series: false,
            },
            remote_path_mappings: [],
          }
        default:
          return {}
      }
    }),
    putSettingsSection: vi.fn(),
    getTagUsage: vi.fn().mockResolvedValue({ id: 1, label: 'family', series: 3, episodes: 42 }),
  },
}))

function renderShell(path = '/settings/media-management') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SettingsShell />
    </MemoryRouter>,
  )
}

describe('SettingsShell', () => {
  it('renders the 16-section nav (the P5 + PR4 + B5 settings IA contract)', () => {
    renderShell()
    // All 16 sections are present as nav items (13 Sonarr + notifications +
    // apps + the Readarr B5 books import lists; the indexers slug is now the
    // Indexer Proxies section).
    expect(SETTINGS_SECTIONS).toHaveLength(16)
    for (const s of SETTINGS_SECTIONS) {
      expect(screen.getByTestId(`settings-nav-${s.slug}`)).toHaveTextContent(s.label)
    }
  })

  it('renders the default section (media-management)', () => {
    renderShell('/settings/media-management')
    // The default section's form mounts (the card testid is present).
    expect(screen.getByTestId('media-management-card')).toBeInTheDocument()
  })

  it('renders each implemented section for its slug', async () => {
    const cases: [string, string][] = [
      ['/settings/general', 'general-card'],
      ['/settings/ui', 'ui-card'],
      ['/settings/quality', 'quality-card'],
      ['/settings/profiles', 'profiles-card'],
      ['/settings/tags', 'tags-card'],
      // Prowlarr PR4: the indexers slug now renders the Indexer Proxies
      // section (empty state on the mock's empty list).
      ['/settings/indexers', 'prox-empty'],
      ['/settings/download-clients', 'dc-card'],
      ['/settings/custom-formats', 'cf-card'],
      ['/settings/connect', 'connect-card'],
      // Prowlarr PR4: the two new slugs.
      ['/settings/notifications', 'notif-empty'],
      ['/settings/apps', 'apps-card'],
      ['/settings/metadata', 'metadata-card'],
      ['/settings/metadata-source', 'ms-card'],
      ['/settings/import-lists', 'import-lists-card'],
      // Readarr B5: the books import-lists section.
      ['/settings/book-import-lists', 'blb-card'],
    ]
    for (const [path, card] of cases) {
      const { unmount } = renderShell(path)
      expect(await screen.findByTestId(card)).toBeInTheDocument()
      unmount()
    }
  })

  it('renders the unknown-section state for a non-section slug', async () => {
    renderShell('/settings/nope')
    expect(await screen.findByTestId('settings-empty-nope')).toBeInTheDocument()
  })
})

// #154: the section sidebar becomes a horizontal tab row, and the
// first-class Indexers hub (the rail entry the shell issue #148 removed)
// lands in that row as a new tab.
function renderShellWithHub() {
  // LocationProbe mirrors the current route so the test can assert
  // navigation (MemoryRouter does not touch window.location).
  function LocationProbe() {
    const { pathname } = useLocation()
    return <div data-testid="loc-probe">{pathname}</div>
  }
  return render(
    <MemoryRouter initialEntries={['/settings/general']}>
      <Routes>
        <Route path="/indexers" element={<div data-testid="hub-route" />} />
        <Route path="/settings/:section" element={<SettingsShell />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  )
}

describe('SettingsShell tab row (#154)', () => {
  it('renders the Indexers hub tab alongside the 16 section tabs', async () => {
    renderShellWithHub()
    await screen.findByTestId('general-card')
    expect(screen.getByTestId('settings-nav-indexers-hub')).toHaveTextContent('Indexers')
  })

  it('clicking the Indexers hub tab navigates to the hub route', async () => {
    const user = userEvent.setup()
    renderShellWithHub()
    await screen.findByTestId('general-card')
    await user.click(screen.getByTestId('settings-nav-indexers-hub'))
    expect(await screen.findByTestId('hub-route')).toBeInTheDocument()
    expect(screen.getByTestId('loc-probe')).toHaveTextContent('/indexers')
  })

  it('every section is reachable as a tab', async () => {
    const user = userEvent.setup()
    renderShellWithHub()
    await screen.findByTestId('general-card')
    for (const s of SETTINGS_SECTIONS) {
      await user.click(screen.getByTestId(`settings-nav-${s.slug}`))
      await waitFor(() =>
        expect(screen.getByTestId('loc-probe')).toHaveTextContent(`/settings/${s.slug}`),
      )
    }
  })
})
