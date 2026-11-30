// #153: History is now the History tab of the unified Activity surface.
//
// This panel is a port of the old dedicated history page (P3): the global
// cross-media event feed with a date (since) filter and a media link per
// event, against the existing /history endpoint. The event-type filter is
// now a chip row (the reference filter chips, replacing the #121 Dropdown),
// a sort control re-orders the feed client-side (the endpoint exposes no
// sort parameter — it orders by the existing `at` field), and the feed is
// paginated with the shared tab pager (the reference page-size control).
//
// The chip row, sort, pager, and "No results" + clear-filters empty state
// are translated from:
//   seerr/src/components/RequestList/index.tsx @ 9399fe5a
//   (Seerr fork; the reference Requests page). Translated, not copied: the
//   Seerr Next.js + SWR implementation is re-implemented on Mediarr's
//   React-Router + fetch-client stack against the existing v1 endpoints.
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

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { client } from '../../api/client'
import type { GlobalHistoryItem, MediaKind } from '../../api/types'
import { DEFAULT_PAGE_SIZE } from '../../components/list'
import { TbButton } from '../../components/ui'
import { Badge } from '../../components/primitives'
import { timeAgo } from '../../lib/format'
import { KIND_PILL } from '../../components/discover/poster-cell'
import { ActivityChip, ActivityEmptyState, ActivityPagination, eventTone } from './activity-shared'

function mediaPath(kind: MediaKind, id: number): string {
  switch (kind) {
    case 'tv':
      return `/tv/${id}`
    case 'movie':
      return '/movies'
    case 'music':
      return '/music'
    case 'book':
      return '/books'
    default:
      return '/'
  }
}

const EVENT_TYPES = [
  'added',
  'monitored',
  'unmonitored',
  'search-requested',
  'searched',
  'download',
  'imported',
  'import',
]

export function HistoryPanel() {
  const [items, setItems] = useState<GlobalHistoryItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [since, setSince] = useState('')
  const [event, setEvent] = useState('')
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      // `since` is an RFC 3339 bound; a bare <input date> gives YYYY-MM-DD, so
      // normalise to start-of-day UTC before sending.
      const rows = await client.listGlobalHistory({
        since: since ? `${since}T00:00:00Z` : undefined,
        event: event || undefined,
        limit: 100,
      })
      setItems(rows)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'failed to load history')
    } finally {
      setLoading(false)
    }
  }, [since, event])

  useEffect(() => {
    void load()
  }, [load])

  // The sort control re-orders the fetched feed client-side: the endpoint
  // exposes no sort parameter, so this orders by the existing `at` field.
  const sorted = useMemo(() => {
    if (!items) return []
    const list = [...items]
    list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    return sort === 'newest' ? list.reverse() : list
  }, [items, sort])

  // Client-side paging over the sorted feed (the endpoint caps the feed at
  // limit=100 and exposes no page parameter).
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const safePage = Math.min(page, pageCount)
  const paged = sorted.slice((safePage - 1) * pageSize, safePage * pageSize)

  function clearFilters() {
    setEvent('')
    setSince('')
    setPage(1)
  }

  return (
    <div data-testid="history">
      <div className="list-controls" data-testid="history-controls">
        <TbButton icon="⟳" label="Refresh" testId="history-refresh" onClick={() => void load()} />
        {/* #153: the event-type filter is a chip row (the reference filter
            chips), replacing the #121 Dropdown. The testid stays on the
            control so e2e parity keeps working. */}
        <div className="chip-row" role="group" aria-label="Filter by event" data-testid="history-event">
          <ActivityChip
            active={event === ''}
            onClick={() => {
              setEvent('')
              setPage(1)
            }}
            testId="history-filter-all"
          >
            All
          </ActivityChip>
          {EVENT_TYPES.map((t) => (
            <ActivityChip
              key={t}
              active={event === t}
              onClick={() => {
                setEvent(t)
                setPage(1)
              }}
              testId={`history-filter-${t}`}
            >
              {t}
            </ActivityChip>
          ))}
        </div>
        <input
          type="date"
          value={since}
          onChange={(e) => {
            setSince(e.target.value)
            setPage(1)
          }}
          data-testid="history-since"
          aria-label="Since date"
          style={{ width: 'auto' }}
        />
        <select
          className="activity-select"
          value={sort}
          onChange={(e) => setSort(e.target.value as 'newest' | 'oldest')}
          data-testid="activity-sort-history"
          aria-label="Sort history by event time"
        >
          <option value="newest">Most recent</option>
          <option value="oldest">Oldest</option>
        </select>
        <span className="dim small list-count">
          {items?.length ?? 0} {items?.length === 1 ? 'event' : 'events'}
        </span>
      </div>
      {error ? (
        <div className="card" data-testid="history-error">
          <p className="error" data-testid="history-error-message">
            {error}
          </p>
          <button onClick={() => void load()}>Retry</button>
        </div>
      ) : loading && !items ? (
        <p className="dim">Loading history…</p>
      ) : !items || items.length === 0 ? (
        <ActivityEmptyState
          testId="history-empty"
          title="No history yet"
          message="Lifecycle events (added, monitored, searched, imported, …) across all libraries appear here."
          filtersActive={event !== '' || since !== ''}
          onClear={clearFilters}
          clearTestId="activity-empty-clear-history"
        />
      ) : (
        <>
          <div className="card" data-testid="history-feed-wrap">
            <ul className="feed" data-testid="history-feed">
              {paged.map((h, i) => {
                const idx = (safePage - 1) * pageSize + i
                return (
                  <li key={`${h.kind}-${h.parent_id}-${h.event}-${h.at}-${i}`} className="feed-item" data-testid={`history-item-${idx}`}>
                    <Badge tone={KIND_PILL[h.kind].tone}>{KIND_PILL[h.kind].label}</Badge>
                    <Badge tone={eventTone(h.event)}>{h.event}</Badge>
                    <span className="feed-main">
                      <span className="feed-title">
                        <Link to={mediaPath(h.kind, h.parent_id)} data-testid={`history-link-${idx}`}>
                          {h.name}
                        </Link>
                      </span>
                      <span className="dim small">
                        {h.detail ? `${h.detail} · ` : ''}
                        {timeAgo(h.at)}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
          <ActivityPagination
            testId="activity-pager-history"
            page={safePage}
            pageSize={pageSize}
            total={sorted.length}
            onPage={setPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setPage(1)
            }}
          />
        </>
      )}
    </div>
  )
}
