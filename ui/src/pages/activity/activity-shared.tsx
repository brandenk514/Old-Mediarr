// #153: shared controls for the unified Activity surface (Queue / History /
// Blocklist tabs).
//
// The filter-chip row, the page-size + Previous/Next pager, and the
// "No results" + clear-filters empty state are translated from:
//   seerr/src/components/RequestList/index.tsx @ 9399fe5a
//   (Seerr fork; the reference Requests page: filter chips, "Most Recent"
//    sort, page-size select 5/10/25/50/100, Previous/Next, "No results").
//
// Translated, not copied: the Seerr Next.js + SWR + Next-Router implementation
// is re-implemented on Mediarr's React-Router + fetch-client stack against
// the existing v1 endpoints. No new backend fields are used.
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

import type { ReactNode } from 'react'
import { EmptyState } from '../../components/ui'
import type { SemanticTone } from '../../components/primitives/badge'
import { queueTone } from '../discover/model'

// The reference page-size ladder (RequestList/index.tsx: the 5/10/25/50/100
// select options). 25 is also the repo's DEFAULT_PAGE_SIZE, so every tab
// opens on the existing default.
export const ACTIVITY_PAGE_SIZES = [5, 10, 25, 50, 100]

// Status → semantic tone for the Activity status pills. The reference maps
// request statuses (declined/failed red, pending amber, …) to pill tones;
// Mediarr's real statuses are the queue states plus the blocklist's blocked
// state. blocked → error; everything else follows the Discover activity-card
// mapping (#151), so the two surfaces read as one system.
export function activityStatusTone(status: string): SemanticTone {
  if (status === 'blocked') return 'error'
  return queueTone(status)
}

// History event → semantic tone (carried over from the old History page's
// badge tones: search/import accent, monitoring/added info, everything else
// neutral).
export function eventTone(event: string): SemanticTone {
  if (event === 'search-requested' || event === 'searched' || event === 'imported' || event === 'import') return 'accent'
  if (event === 'added' || event === 'monitored') return 'info'
  return 'neutral'
}

// A single filter chip in the chip row (the reference "All / Pending /
// Processing …" filter chips, translated to our stack).
export function ActivityChip({
  active,
  onClick,
  testId,
  children,
}: {
  active: boolean
  onClick: () => void
  testId: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={active ? 'chip active' : 'chip'}
      aria-pressed={active}
      onClick={onClick}
      data-testid={testId}
    >
      {children}
    </button>
  )
}

// The tab pager: "Showing N–M of T" + page-size select + Previous/Next, the
// direct translation of the reference pager footer (RequestList/index.tsx
// 387–412: the page-size select and the prev/next buttons).
export function ActivityPagination({
  testId,
  page,
  pageSize,
  total,
  onPage,
  onPageSizeChange,
}: {
  testId: string
  page: number
  pageSize: number
  total: number
  onPage: (page: number) => void
  onPageSizeChange: (size: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  return (
    <nav className="activity-pager" aria-label="Pagination" data-testid={testId}>
      {total > 0 && (
        <span data-testid={`${testId}-range`}>
          Showing {from}–{to} of {total}
        </span>
      )}
      <label className="activity-pager-size">
        Per page
        <select
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          data-testid={`${testId}-pagesize`}
        >
          {ACTIVITY_PAGE_SIZES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <div className="activity-pager-nav">
        <button
          type="button"
          className="ghost"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          data-testid={`${testId}-prev`}
        >
          ← Prev
        </button>
        <button
          type="button"
          className="ghost"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          data-testid={`${testId}-next`}
        >
          Next →
        </button>
      </div>
    </nav>
  )
}

// The per-tab designed empty state (the reference "No results" + "Show All
// Requests" empty state, translated: the contextual action is "Clear
// filters", and it only appears when a filter is actually active).
export function ActivityEmptyState({
  testId,
  title,
  message,
  filtersActive,
  onClear,
  clearTestId,
}: {
  testId: string
  title: string
  message: string
  filtersActive: boolean
  onClear: () => void
  clearTestId: string
}) {
  if (filtersActive) {
    return (
      <EmptyState testId={testId} title="No results" message="Nothing matches the current filters.">
        <button type="button" className="ghost" onClick={onClear} data-testid={clearTestId}>
          Clear filters
        </button>
      </EmptyState>
    )
  }
  return <EmptyState testId={testId} title={title} message={message} />
}
