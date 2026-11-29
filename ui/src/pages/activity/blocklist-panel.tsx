// #153: Blocklist is now the Blocklist tab of the unified Activity surface.
//
// This panel is a port of the old dedicated blocklist page (P3): the blocked
// (rejected) releases list with refresh, per-row unblock, and the reason
// column, against the existing /blocklist endpoints. The kind filter is now
// a chip row (the reference filter chips, replacing the #121 Dropdown), a
// sort control re-orders the list client-side (the endpoint exposes no sort
// parameter — it orders by the existing created_at field), the list is
// paginated with the shared tab pager, and each row carries a kind pill and
// a semantic "blocked" status pill.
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
import { client } from '../../api/client'
import type { BlocklistEntry, MediaKind } from '../../api/types'
import { DEFAULT_PAGE_SIZE } from '../../components/list'
import { TbButton } from '../../components/ui'
import { Badge } from '../../components/primitives'
import { timeAgo } from '../../lib/format'
import { KIND_PILL } from '../../components/discover/poster-cell'
import { ActivityChip, ActivityEmptyState, ActivityPagination, activityStatusTone } from './activity-shared'

const KINDS: MediaKind[] = ['movie', 'tv', 'music', 'book']

export function BlocklistPanel() {
  const [items, setItems] = useState<BlocklistEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [kind, setKind] = useState<MediaKind | ''>('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await client.listBlocklist({ kind: kind || undefined })
      setItems(rows)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'failed to load blocklist')
    } finally {
      setLoading(false)
    }
  }, [kind])

  useEffect(() => {
    void load()
  }, [load])

  async function unblock(id: number) {
    setBusyId(id)
    try {
      await client.unblockRelease(id)
      setItems((prev) => (prev ? prev.filter((r) => r.id !== id) : prev))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'failed to unblock release')
    } finally {
      setBusyId(null)
    }
  }

  // The sort control re-orders the fetched list client-side: the endpoint
  // exposes no sort parameter, so this orders by the existing created_at
  // field (the "blocked" time).
  const sorted = useMemo(() => {
    if (!items) return []
    const list = [...items]
    list.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    return sort === 'newest' ? list.reverse() : list
  }, [items, sort])

  // Client-side paging over the sorted list (the endpoint exposes no page
  // parameters).
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize))
  const safePage = Math.min(page, pageCount)
  const paged = sorted.slice((safePage - 1) * pageSize, safePage * pageSize)

  function clearFilters() {
    setKind('')
    setPage(1)
  }

  return (
    <div data-testid="blocklist">
      <div className="list-controls" data-testid="blocklist-controls">
        <TbButton icon="⟳" label="Refresh" testId="blocklist-refresh" onClick={() => void load()} />
        {/* #153: the kind filter is a chip row (the reference filter chips),
            replacing the #121 Dropdown. The testid stays on the control so
            e2e parity keeps working. */}
        <div className="chip-row" role="group" aria-label="Filter by kind" data-testid="blocklist-kind">
          <ActivityChip
            active={kind === ''}
            onClick={() => {
              setKind('')
              setPage(1)
            }}
            testId="blocklist-filter-all"
          >
            All
          </ActivityChip>
          {KINDS.map((k) => (
            <ActivityChip
              key={k}
              active={kind === k}
              onClick={() => {
                setKind(k)
                setPage(1)
              }}
              testId={`blocklist-filter-${k}`}
            >
              {k}
            </ActivityChip>
          ))}
        </div>
        <select
          className="activity-select"
          value={sort}
          onChange={(e) => setSort(e.target.value as 'newest' | 'oldest')}
          data-testid="activity-sort-blocklist"
          aria-label="Sort blocklist by blocked time"
        >
          <option value="newest">Most recent</option>
          <option value="oldest">Oldest</option>
        </select>
        <span className="dim small list-count">
          {items?.length ?? 0} {items?.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>
      {error ? (
        <p className="error small" data-testid="blocklist-error">
          {error}
        </p>
      ) : loading && !items ? (
        <p className="dim">Loading blocklist…</p>
      ) : !items || items.length === 0 ? (
        <ActivityEmptyState
          testId="blocklist-empty"
          title="Blocklist is empty"
          message="Blocked (rejected) releases appear here. Unblock a release to let it be considered again."
          filtersActive={kind !== ''}
          onClear={clearFilters}
          clearTestId="activity-empty-clear-blocklist"
        />
      ) : (
        <>
          <div className="list-table blocklist-table" data-testid="blocklist-table">
            <div className="lt-head">
              <span>Release</span>
              <span>Kind</span>
              <span>Media</span>
              <span>Indexer</span>
              <span>Reason</span>
              <span>Status</span>
              <span>Blocked</span>
              <span />
            </div>
            {paged.map((r) => (
              <div key={r.id} className="lt-row" data-testid={`blocklist-row-${r.id}`}>
                <span className="lt-name" title={r.release_title}>
                  {r.release_title}
                </span>
                <Badge tone={KIND_PILL[r.kind].tone}>{KIND_PILL[r.kind].label}</Badge>
                <span className="lt-dim">{r.parent_name || r.kind}</span>
                <span className="lt-dim">{r.indexer || '—'}</span>
                <span className="lt-dim" data-testid={`blocklist-reason-${r.id}`}>
                  {r.reason || '—'}
                </span>
                <Badge tone={activityStatusTone('blocked')} testId={`blocklist-status-${r.id}`}>
                  blocked
                </Badge>
                <span className="lt-dim">{timeAgo(r.created_at)}</span>
                <button
                  className="ghost"
                  data-testid={`blocklist-unblock-${r.id}`}
                  disabled={busyId === r.id}
                  onClick={() => void unblock(r.id)}
                >
                  {busyId === r.id ? '…' : 'Unblock'}
                </button>
              </div>
            ))}
          </div>
          <ActivityPagination
            testId="activity-pager-blocklist"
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
