import {
  EllipsisHorizontalIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { SECTIONS, sectionForPath } from '../nav'

// BottomTabBar is the mobile (≤768px) navigation surface for issue #158
// (Seerr MobileMenu pattern, translated into Mediarr's CSS/token idiom —
// NOT the fork's Tailwind utilities): a fixed bottom bar whose row holds
// the five primary content-kind tabs, a "more" toggle, and — above the row
// — an expandable panel listing all nine top-level sections. The bar has
// safe-area bottom padding, a top border, and a semi-transparent dark
// surface derived from the existing tokens (bar: the gray-800 content
// surface at ~92% opacity; panel: the gray-900 page surface at ~94% —
// Seerr's gray-800/90 + gray-900/90 routed through the #147 tokens).
//
// The tabs are DERIVED from nav.ts (SECTIONS in order, active state from
// sectionForPath) so the bar can never drift from the rail — there is no
// second hardcoded nav list.
//
// v1 choice (recorded per the #158 work order): the bar omits per-section
// badges (e.g. the System health badge) — the rail keeps them.
//
// A11y mirrors the retired #123 NavDrawer's care: the panel is a
// dismissible dialog (close control, Escape, outside click), focus moves
// into the panel on open and back to the "more" toggle on close, and body
// scroll is locked while the panel is open.
export function BottomTabBar() {
  const { pathname } = useLocation()
  const current = sectionForPath(pathname)
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  // The primary tabs: the five content kinds in SECTIONS order (Discover,
  // Movies, Series, Music, Books — #148's always-visible top-level kind
  // rows). Everything else stays reachable through the panel.
  const primary = SECTIONS.slice(0, 5)

  const close = (refocus: boolean) => {
    setOpen(false)
    if (refocus) moreRef.current?.focus()
  }

  // While the panel is open: focus enters the panel, body scroll locks,
  // Escape closes (refocusing the toggle), and an outside pointer-down
  // closes. (Same shape as the UserMenu's open effect, issue #148.)
  useEffect(() => {
    if (!open) return
    panelRef.current?.focus()

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        close(true)
      }
    }
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) close(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  return (
    <div className="tabbar" ref={rootRef} data-testid="bottom-tab-bar">
      {open && (
        <div
          ref={panelRef}
          id="tabbar-panel"
          tabIndex={-1}
          className="tabbar-panel"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          data-testid="tabbar-panel"
        >
          <div className="tabbar-panel-head">
            <span className="tabbar-panel-title">Navigation</span>
            <button
              type="button"
              className="tabbar-panel-close"
              aria-label="Close menu"
              onClick={() => close(true)}
              data-testid="tabbar-panel-close"
            >
              <XMarkIcon aria-hidden className="h-5 w-5" />
            </button>
          </div>
          <div className="tabbar-panel-list">
            {SECTIONS.map((section) => {
              const Icon = section.icon
              const active = current?.id === section.id
              return (
                <Link
                  key={section.id}
                  to={section.to}
                  className="tabbar-panel-item"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setOpen(false)}
                  data-testid={`tabbar-panel-item-${section.id}`}
                >
                  <Icon aria-hidden className="tabbar-item-icon" />
                  <span>{section.label}</span>
                </Link>
              )
            })}
          </div>
        </div>
      )}
      <nav className="tabbar-row" aria-label="Primary">
        {primary.map((section) => {
          const Icon = section.icon
          const active = current?.id === section.id
          return (
            <Link
              key={section.id}
              to={section.to}
              className="tabbar-tab"
              aria-current={active ? 'page' : undefined}
              onClick={() => setOpen(false)}
              data-testid={`tabbar-tab-${section.id}`}
            >
              <Icon aria-hidden className="tabbar-item-icon" />
              <span className="tabbar-tab-label">{section.label}</span>
            </Link>
          )
        })}
        <button
          type="button"
          ref={moreRef}
          className="tabbar-tab tabbar-more"
          aria-label={open ? 'Close navigation panel' : 'More navigation'}
          aria-expanded={open}
          aria-controls="tabbar-panel"
          onClick={() => setOpen((o) => !o)}
          data-testid="tabbar-more"
        >
          {open ? (
            <XMarkIcon aria-hidden className="tabbar-item-icon" />
          ) : (
            <EllipsisHorizontalIcon aria-hidden className="tabbar-item-icon" />
          )}
        </button>
      </nav>
    </div>
  )
}
