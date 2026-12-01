// TabRow — design-system primitive (issue #154).
//
// The horizontal tab row the settings and system areas use: tabs beneath
// the content header, the active tab in the accent color, a thin divider
// under the row, and a select fallback below the sm breakpoint.
//
// Ported from Seerr's SettingsTabs (src/components/Common/SettingsTabs/
// index.tsx; MIT, © 2020 sct) — a translation for our stack: Next.js Link
// becomes a plain button (the page decides routing, the same convention as
// SidebarItem) and the palette classes map onto the design tokens in
// src/styles/tokens.css:
//   active   text-indigo-500 border-indigo-600
//            -> text-accent-hover border-accent
//               (indigo-500 = --color-accent-hover,
//                indigo-600 = --color-accent)
//   inactive text-gray-500 hover:text-gray-300 hover:border-gray-400
//            -> text-text-muted hover:text-text hover:border-text-muted
//               (text-muted = gray-400 / text = gray-200, the nearest
//                tokens for the reference's gray-500 / gray-300)
//   row      border-b border-gray-600 -> border-b border-border
//               (--color-border is gray-600, an exact match)
import { useEffect, useRef, type ReactNode } from 'react'
import { useMediaQuery } from '../../lib/useMediaQuery'

export interface TabDef {
  /** Stable identifier; also the testid suffix. */
  slug: string
  label: ReactNode
  /** The route the tab navigates to. */
  to: string
}

export interface TabRowProps {
  tabs: TabDef[]
  /** The slug of the active tab. */
  activeSlug: string
  /** Called with the chosen tab's `to` (the page does the navigation). */
  onNavigate: (to: string) => void
  /** Accessible name for the nav (e.g. 'Settings sections'). */
  ariaLabel: string
  /**
   * Testid for the nav element; each tab gets `${testIdPrefix}-${slug}`.
   */
  testIdPrefix: string
}

export function TabRow({
  tabs,
  activeSlug,
  onNavigate,
  ariaLabel,
  testIdPrefix,
}: TabRowProps) {
  // The reference's mobile fallback: a select (sm:hidden) instead of the
  // row (hidden sm:block); sm = 640px.
  const isMobile = useMediaQuery('(max-width: 640px)')

  // #158: the row scrolls horizontally (overflow-x-auto wrapper below) —
  // keep the ACTIVE tab in view on mount and whenever it changes: a
  // deep-link (e.g. /settings/general) lands on a section whose tab may be
  // off-screen (17 settings tabs at the 768 tier). 'nearest' on both axes,
  // so an in-view tab never scrolls the page vertically.
  const activeTabRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeSlug])

  const tabClass = (active: boolean) =>
    [
      // The reference's tab metrics (px-1 py-4 ml-8 first:ml-0) keep the
      // row's wide-spaced underline rhythm.
      'ml-8 whitespace-nowrap border-b-2 border-transparent px-1 py-4 text-sm font-medium leading-5 transition duration-300 first:ml-0',
      active
        ? 'border-accent text-accent-hover'
        : 'text-text-muted hover:border-text-muted hover:text-text',
    ].join(' ')

  // The reference's mobile fallback: a select (sm:hidden) instead of the
  // row (hidden sm:block); sm = 640px.
  if (isMobile) {
    return (
      <div>
        <label htmlFor={`${testIdPrefix}-select`} className="sr-only">
          Select a Tab
        </label>
        <select
          id={`${testIdPrefix}-select`}
          aria-label="Selected Tab"
          className="w-full max-w-xs rounded-md border border-border bg-surface px-3 py-2 text-sm text-text"
          defaultValue={activeSlug}
          onChange={(e) => {
            const to = tabs.find((t) => t.slug === e.target.value)?.to
            if (to) onNavigate(to)
          }}
        >
          {tabs.map((t) => (
            <option key={t.slug} value={t.slug}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto border-b border-border">
      <nav aria-label={ariaLabel} className="flex" data-testid={testIdPrefix}>
        {tabs.map((t) => {
          const active = t.slug === activeSlug
          return (
            <button
              key={t.slug}
              type="button"
              aria-current={active ? 'page' : undefined}
              ref={active ? activeTabRef : undefined}
              className={tabClass(active)}
              onClick={() => onNavigate(t.to)}
              data-testid={`${testIdPrefix}-${t.slug}`}
            >
              {t.label}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
