import { useLocation, useNavigate } from 'react-router-dom'
import { TabRow } from '../../components/primitives'
import { INDEXER_HUB_SLUG, SETTINGS_TABS } from '../settings/SettingsShell'
import { IndexerHubPage } from './IndexerHub'
import { IndexerStatsPage } from './IndexerStats'
import { ReleaseSearchPage } from './ReleaseSearch'
import { SearchHistoryPage } from './SearchHistory'

// IndexerSettingsShell hosts the first-class Indexers hub under the
// settings tab row (issue #154): the rail entry the shell issue #148
// removed lands here as the Indexers tab, so the hub keeps its full
// functionality while the tab row gives it the settings treatment. The hub
// keeps its own routes (deep links + the rail sub-links keep working); on
// every hub route the tab row shows with the hub tab active.
export function IndexerSettingsShell() {
  const { pathname } = useLocation()
  const navigate = useNavigate()

  // The four hub routes (App.tsx): /indexers (the hub), /indexers/stats,
  // /search and /history. Everything else under /indexers/ is a 404 route,
  // and the hub is the right surface for it.
  const isStats = pathname === '/indexers/stats'
  const isHub = pathname.startsWith('/indexers') && !isStats

  return (
    <div data-testid="settings-shell">
      <div className="page-head">
        <h2>Settings</h2>
      </div>
      <TabRow
        tabs={SETTINGS_TABS}
        activeSlug={INDEXER_HUB_SLUG}
        onNavigate={(to) => navigate(to)}
        ariaLabel="Settings sections"
        testIdPrefix="settings-nav"
      />
      <div style={{ minWidth: 0 }}>
        {pathname === '/search' && <ReleaseSearchPage />}
        {pathname === '/history' && <SearchHistoryPage />}
        {isStats && <IndexerStatsPage />}
        {isHub && <IndexerHubPage />}
      </div>
    </div>
  )
}
