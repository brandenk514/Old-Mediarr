import { useLocation, useNavigate } from 'react-router-dom'
import { TabRow, type TabDef } from '../../components/primitives'
import { GeneralSection } from './sections/GeneralSection'
import { UISection } from './sections/UISection'
import { QualitySection } from './sections/QualitySection'
import { ProfilesSection } from './sections/ProfilesSection'
import { TagsSection } from './sections/TagsSection'
import { MediaManagementSection } from './sections/MediaManagementSection'
import { IndexerProxiesSection } from './sections/IndexerProxiesSection'
import { DownloadClientsSection } from './sections/DownloadClientsSection'
import { CustomFormatsSection } from './sections/CustomFormatsSection'
import { ConnectSection } from './sections/ConnectSection'
import { NotificationsSection } from './sections/NotificationsSection'
import { AppsSection } from './sections/AppsSection'
import { MetadataSection } from './sections/MetadataSection'
import { MetadataSourceSection } from './sections/MetadataSourceSection'
import { ImportListsSection } from './sections/ImportListsSection'
import { BookImportListsSection } from './sections/BookImportListsSection'

// The 15 Sonarr settings sections (the settings IA contract, P1), plus the
// two Prowlarr PR4 additions: the `indexers` slug becomes the Indexer Proxies
// section (FlareSolverr instances + tag routing) and `notifications` / `apps`
// are new slugs (apps is a read-only legacy note — no backend surface). Each
// section is a route (/settings/:section). P1 established the nav + layout;
// P5 decomposes the legacy monolithic settings page into per-section forms:
// the generic sections ride the per-section document endpoints, while
// indexers, download-clients, notifications and proxies keep their dedicated
// endpoints.
export const SETTINGS_SECTIONS: { slug: string; label: string }[] = [
  { slug: 'media-management', label: 'Media Management' },
  { slug: 'profiles', label: 'Profiles' },
  { slug: 'quality', label: 'Quality' },
  { slug: 'custom-formats', label: 'Custom Formats' },
  { slug: 'indexers', label: 'Indexer Proxies' },
  { slug: 'download-clients', label: 'Download Clients' },
  { slug: 'import-lists', label: 'Import Lists' },
  // Readarr B5: the books import-lists section (goodreads / lazylibrarian /
  // readarr bridge lists + exclusions).
  { slug: 'book-import-lists', label: 'Books Import Lists' },
  { slug: 'connect', label: 'Connect' },
  { slug: 'notifications', label: 'Notifications' },
  { slug: 'apps', label: 'Apps' },
  { slug: 'metadata', label: 'Metadata' },
  { slug: 'metadata-source', label: 'Metadata Source' },
  { slug: 'tags', label: 'Tags' },
  { slug: 'general', label: 'General' },
  { slug: 'ui', label: 'UI' },
]

// #154: the in-page section sidebar is a horizontal tab row (the Seerr
// SettingsTabs treatment), and the first-class Indexers hub — the rail
// entry the shell issue #148 removed — lands in the row as a new tab. The
// hub tab owns the hub routes: /indexers and /indexers/stats (prefix), and
// the two bare routes the rail sub-links point at, /search and /history
// (exact: /search/all is the global search page, not the hub).
export const INDEXER_HUB_SLUG = 'indexers-hub'
export const INDEXER_HUB_BASES = ['/search', '/history', '/indexers']

// activeSettingsTab maps a pathname to the active tab slug: a settings
// section, the Indexers hub on the hub routes, or null when a
// /settings/:slug path names a section that does not exist (the P5
// "Unknown section" state; the tab row simply has no active tab).
export function activeSettingsTab(pathname: string): string | null {
  if (pathname === '/settings') return 'media-management'
  if (pathname.startsWith('/settings/')) {
    const slug = pathname.split('/')[2]
    return SETTINGS_SECTIONS.some((s) => s.slug === slug) ? slug : null
  }
  if (
    INDEXER_HUB_BASES.some(
      (b) => pathname === b || (b === '/indexers' && pathname.startsWith(`${b}/`)),
    )
  ) {
    return INDEXER_HUB_SLUG
  }
  return 'media-management'
}

// The settings tab model (#154): the Indexers hub tab first, then the 16
// section tabs in SETTINGS_SECTIONS order.
export const SETTINGS_TABS: TabDef[] = [
  { slug: INDEXER_HUB_SLUG, label: 'Indexers', to: '/indexers' },
  ...SETTINGS_SECTIONS.map((s) => ({ slug: s.slug, label: s.label, to: `/settings/${s.slug}` })),
]

// renderSection maps a slug to its P5 section component. All 15 sections
// have forms; the generic ones ride the per-section document endpoints.
function renderSection(slug: string) {
  switch (slug) {
    case 'media-management':
      return <MediaManagementSection />
    case 'profiles':
      return <ProfilesSection />
    case 'quality':
      return <QualitySection />
    case 'tags':
      return <TagsSection />
    case 'general':
      return <GeneralSection />
    case 'ui':
      return <UISection />
    // Prowlarr PR4: the slug is kept for the IA contract; the section is now
    // the Indexer Proxies (FlareSolverr) CRUD + test surface.
    case 'indexers':
      return <IndexerProxiesSection />
    case 'download-clients':
      return <DownloadClientsSection />
    case 'custom-formats':
      return <CustomFormatsSection />
    case 'connect':
      return <ConnectSection />
    // Prowlarr PR4: saved notification sinks (webhook / Plex / Jellyfin / Emby).
    case 'notifications':
      return <NotificationsSection />
    // Prowlarr PR4: read-only legacy note — no backend surface.
    case 'apps':
      return <AppsSection />
    case 'metadata':
      return <MetadataSection />
    case 'metadata-source':
      return <MetadataSourceSection />
    case 'import-lists':
      return <ImportListsSection />
    // Readarr B5: the books import lists (goodreads / lazylibrarian /
    // readarr bridge + exclusions).
    case 'book-import-lists':
      return <BookImportListsSection />
    default:
      return (
        <div className="empty-state" data-testid={`settings-empty-${slug}`}>
          <h3>Unknown section</h3>
          <p>This settings section does not exist.</p>
        </div>
      )
  }
}

// SettingsShell is the settings IA (#154): a page header, a horizontal
// tab row (every section + the Indexers hub), and the active section's
// form. The default section (media-management) matches the P1 e2e
// contract.
export function SettingsShell() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const current = activeSettingsTab(pathname)

  return (
    <div data-testid="settings-shell">
      <div className="page-head">
        <h2>Settings</h2>
      </div>
      <TabRow
        tabs={SETTINGS_TABS}
        activeSlug={current ?? ''}
        onNavigate={(to) => navigate(to)}
        ariaLabel="Settings sections"
        testIdPrefix="settings-nav"
      />
      <div style={{ minWidth: 0 }}>
        {current === null ? (
          <div className="empty-state" data-testid={`settings-empty-${pathname.split('/')[2]}`}>
            <h3>Unknown section</h3>
            <p>This settings section does not exist.</p>
          </div>
        ) : (
          renderSection(current)
        )}
      </div>
    </div>
  )
}
