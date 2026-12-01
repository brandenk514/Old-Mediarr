// #153: the unified Activity surface — Queue / History / Blocklist are the
// tabs of one page. The three old routes (/activity/queue, /activity/history,
// /activity/blocklist) and the legacy /queue route all land on the right tab:
// the selected tab is derived from the URL, and clicking a tab navigates to
// its route, so rail links, bookmarks, and e2e route-parity keep working.
//
// The tabbed single-surface structure is translated from the reference
// Requests page (seerr/src/components/RequestList/index.tsx @ 9399fe5a —
// Seerr fork): one surface, filter chips + sort + page-size per tab.
//
// ---------------------------------------------------------------------------
// MIT License
//
// Copyright (c) 2020 sct
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
// FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
// DEALINGS IN THE SOFTWARE.
// ---------------------------------------------------------------------------

import { useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { BlocklistPanel } from './blocklist-panel'
import { HistoryPanel } from './history-panel'
import { QueuePanel } from './queue-panel'

export type ActivityTab = 'queue' | 'history' | 'blocklist'

const ACTIVITY_TABS: { tab: ActivityTab; label: string }[] = [
  { tab: 'queue', label: 'Queue' },
  { tab: 'history', label: 'History' },
  { tab: 'blocklist', label: 'Blocklist' },
]

// Tab ↔ route: the same three sub-routes the rail and e2e already know.
const TAB_PATHS: Record<ActivityTab, string> = {
  queue: '/activity/queue',
  history: '/activity/history',
  blocklist: '/activity/blocklist',
}

// The selected tab for a URL. The known sub-routes map one-to-one; the
// legacy /queue (and anything unexpected) falls through to the Queue tab.
export function tabForPathname(pathname: string): ActivityTab {
  if (pathname === '/activity/history') return 'history'
  if (pathname === '/activity/blocklist') return 'blocklist'
  return 'queue'
}

export function ActivityPage() {
  const location = useLocation()
  const tab = tabForPathname(location.pathname)
  const tabRowRef = useRef<HTMLDivElement>(null)

  // #158: the tab row is the horizontal scroll container at the mobile
  // tiers (.activity-tabs, index.css — the 768px block, which covers both
  // the 375 and 768 tiers). Keep the ACTIVE tab in view on mount and on
  // every tab change (deep-links land on the tab the URL names): 'nearest'
  // on both axes, so a row that already fits — the current three tabs —
  // never scrolls the page.
  useEffect(() => {
    const active = tabRowRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [tab])

  return (
    <div className="list-page" data-testid="activity-page">
      <div className="page-head">
        <h2 data-testid="activity-page-title">Activity</h2>
      </div>
      <div
        ref={tabRowRef}
        className="segmented activity-tabs"
        role="tablist"
        aria-label="Activity"
        data-testid="activity-tabs"
      >
        {ACTIVITY_TABS.map(({ tab: t, label }) => (
          <NavLink
            key={t}
            to={TAB_PATHS[t]}
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? 'seg active' : 'seg'}
            data-testid={`activity-tab-${t}`}
          >
            {label}
          </NavLink>
        ))}
      </div>
      {tab === 'queue' && <QueuePanel />}
      {tab === 'history' && <HistoryPanel />}
      {tab === 'blocklist' && <BlocklistPanel />}
    </div>
  )
}
