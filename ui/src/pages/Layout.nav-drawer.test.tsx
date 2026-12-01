import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'
import { Layout } from './Layout'

// The shell's version pill fetches /version raw; keep it off the network
// in tests.
vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }))

vi.mock('../api/client', () => ({
  client: {
    // The sidebar's health badge endpoint (the rail keeps polling it; the
    // bottom bar omits badges in v1, issue #158).
    getSystemHealth: vi.fn().mockResolvedValue({ checks: [], ok: 1, warning: 0, error: 0 }),
  },
}))

// The responsive shell's breakpoint (issue #123).
function stubMobile(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  )
}

function renderLayout(initial = '/library') {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <AuthProvider>
        <Layout>
          <div data-testid="page-content">content</div>
        </Layout>
      </AuthProvider>
    </MemoryRouter>,
  )
}

// Like renderLayout, but the page content observes the current location so
// nav-triggered routing is observable.
function renderLayoutWithLocationProbe(initial = '/library') {
  let observed = ''
  function LocationProbe() {
    const location = useLocation()
    observed = `${location.pathname}${location.search}`
    return null
  }
  render(
    <MemoryRouter initialEntries={[initial]}>
      <AuthProvider>
        <Layout>
          <LocationProbe />
        </Layout>
      </AuthProvider>
    </MemoryRouter>,
  )
  return {
    get observedLocation() {
      return observed
    },
  }
}

// The nine top-level section ids (nav.ts SECTIONS order) — every one must
// stay reachable from the mobile shell, now via the bottom bar's panel.
const RAIL_IDS = [
  'discover',
  'movie',
  'tv',
  'music',
  'book',
  'activity',
  'calendar',
  'settings',
  'system',
]

// #148's always-visible top-level kind rows — the bar's primary tabs.
const PRIMARY_IDS = ['discover', 'movie', 'tv', 'music', 'book']

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllGlobals())

describe('mobile bottom tab bar (issue #158, replaces the #123 nav drawer)', () => {
  it('renders the fixed bottom bar with the 5 primary tabs; hamburger and drawer are gone', () => {
    stubMobile(true)
    renderLayout()
    // The bar is a direct child of the app root (the fixed bottom chrome;
    // position: fixed; bottom: 0 lives on .tabbar in index.css).
    const bar = screen.getByTestId('bottom-tab-bar')
    expect(bar).toHaveClass('tabbar')
    expect(bar.parentElement).toHaveClass('app')
    // The five primary tabs (nav.ts SECTIONS order) are in the bar…
    for (const id of PRIMARY_IDS) {
      expect(bar).toContainElement(screen.getByTestId(`tabbar-tab-${id}`))
    }
    // …the "more" toggle is there too…
    expect(bar).toContainElement(screen.getByTestId('tabbar-more'))
    // …and the #123 hamburger + drawer are GONE from the mobile shell.
    expect(screen.queryByTestId('nav-toggle')).not.toBeInTheDocument()
    expect(screen.queryByTestId('nav-drawer')).not.toBeInTheDocument()
    // The fixed rail is hidden from the mobile shell (no duplicate nav).
    expect(screen.queryByTestId('rail-discover')).not.toBeInTheDocument()
  })

  it('renders the rail and no bottom bar at desktop widths', () => {
    stubMobile(false)
    renderLayout()
    // The fixed rail is the desktop navigation, byte-for-byte as before.
    expect(screen.getByTestId('rail-discover')).toBeInTheDocument()
    expect(screen.queryByTestId('bottom-tab-bar')).not.toBeInTheDocument()
    expect(screen.queryByTestId('nav-toggle')).not.toBeInTheDocument()
  })

  it('keeps the search full-width (form present) and the avatar menu reachable on mobile', () => {
    stubMobile(true)
    renderLayout()
    // #158: the hamburger is retired; the header is search + essentials.
    expect(screen.queryByTestId('nav-toggle')).not.toBeInTheDocument()
    // The pill search keeps its #117 testids (full width at ≤768px via the
    // .content-search max-width: none rule in index.css)…
    const form = screen.getByTestId('global-search-form')
    expect(form).toBeInTheDocument()
    expect(screen.getByTestId('global-search')).toBeInTheDocument()
    // …and the avatar menu stays reachable.
    expect(screen.getByTestId('user-menu')).toBeInTheDocument()
  })

  it('marks the active tab from sectionForPath and navigates on tab click', async () => {
    stubMobile(true)
    const user = userEvent.setup()
    const probe = renderLayoutWithLocationProbe('/movies')
    expect(screen.getByTestId('tabbar-tab-movie')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('tabbar-tab-discover')).not.toHaveAttribute('aria-current')

    await user.click(screen.getByTestId('tabbar-tab-discover'))

    // Read the getter AFTER the navigation: it reflects the settled route,
    // and the active tab follows sectionForPath (not click order).
    expect(probe.observedLocation).toBe('/discover')
    expect(screen.getByTestId('tabbar-tab-discover')).toHaveAttribute('aria-current', 'page')
    expect(screen.getByTestId('tabbar-tab-movie')).not.toHaveAttribute('aria-current')
  })

  it('every primary tab navigates to its section route', async () => {
    stubMobile(true)
    const user = userEvent.setup()
    const probe = renderLayoutWithLocationProbe('/library')
    const targets: Array<[string, string]> = [
      ['discover', '/discover'],
      ['movie', '/movies'],
      ['tv', '/tv'],
      ['music', '/music'],
      ['book', '/books'],
    ]
    for (const [id, to] of targets) {
      await user.click(screen.getByTestId(`tabbar-tab-${id}`))
      expect(probe.observedLocation).toBe(to)
    }
  })

  it('the more button opens a panel listing all 9 sections', async () => {
    stubMobile(true)
    const user = userEvent.setup()
    renderLayout()
    const more = screen.getByTestId('tabbar-more')
    expect(more).toHaveAttribute('aria-expanded', 'false')

    await user.click(more)

    const panel = screen.getByTestId('tabbar-panel')
    expect(more).toHaveAttribute('aria-expanded', 'true')
    // All nine top-level sections (incl. the non-primary Activity,
    // Calendar, Settings, System) stay reachable from the panel.
    for (const id of RAIL_IDS) {
      expect(panel).toContainElement(screen.getByTestId(`tabbar-panel-item-${id}`))
    }
  })

  it('clicking a panel item navigates AND closes the panel', async () => {
    stubMobile(true)
    const user = userEvent.setup()
    const probe = renderLayoutWithLocationProbe('/movies')
    await user.click(screen.getByTestId('tabbar-more'))
    expect(screen.getByTestId('tabbar-panel')).toBeInTheDocument()

    await user.click(screen.getByTestId('tabbar-panel-item-activity'))

    expect(screen.queryByTestId('tabbar-panel')).not.toBeInTheDocument()
    expect(probe.observedLocation).toBe('/activity/queue')
    expect(screen.getByTestId('tabbar-more')).toHaveAttribute('aria-expanded', 'false')
  })

  it('moves focus into the panel on open and back to the more button on close', async () => {
    stubMobile(true)
    const user = userEvent.setup()
    renderLayout()
    const more = screen.getByTestId('tabbar-more')
    await user.click(more)
    const panel = screen.getByTestId('tabbar-panel')
    expect(panel.contains(document.activeElement as HTMLElement)).toBe(true)

    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('tabbar-panel')).not.toBeInTheDocument()
    expect(more).toHaveFocus()
  })

  it('renders a close control that closes the panel (and restores focus)', async () => {
    stubMobile(true)
    const user = userEvent.setup()
    renderLayout()
    await user.click(screen.getByTestId('tabbar-more'))

    const close = screen.getByTestId('tabbar-panel-close')
    expect(close).toHaveAttribute('aria-label', 'Close menu')
    expect(screen.getByTestId('tabbar-panel')).toContainElement(close)

    await user.click(close)
    expect(screen.queryByTestId('tabbar-panel')).not.toBeInTheDocument()
    expect(screen.getByTestId('tabbar-more')).toHaveFocus()
    expect(screen.getByTestId('tabbar-more')).toHaveAttribute('aria-expanded', 'false')
  })

  it('closes on Escape', async () => {
    stubMobile(true)
    const user = userEvent.setup()
    renderLayout()
    await user.click(screen.getByTestId('tabbar-more'))
    expect(screen.getByTestId('tabbar-panel')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('tabbar-panel')).not.toBeInTheDocument()
    expect(screen.getByTestId('tabbar-more')).toHaveAttribute('aria-expanded', 'false')
  })

  it('closes on an outside click, but not on a click inside the panel', async () => {
    stubMobile(true)
    renderLayout()
    await act(async () => {
      screen.getByTestId('tabbar-more').click()
    })
    const panel = screen.getByTestId('tabbar-panel')

    // A pointer-down landing inside the bar/panel must NOT close it.
    act(() => {
      panel.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    })
    expect(screen.getByTestId('tabbar-panel')).toBeInTheDocument()

    // A pointer-down outside the bar closes it.
    act(() => {
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    })
    expect(screen.queryByTestId('tabbar-panel')).not.toBeInTheDocument()
  })

  it('locks body scroll while the panel is open and restores it on close', async () => {
    stubMobile(true)
    const user = userEvent.setup()
    renderLayout()
    expect(document.body.style.overflow).toBe('')
    await user.click(screen.getByTestId('tabbar-more'))
    expect(document.body.style.overflow).toBe('hidden')
    await user.keyboard('{Escape}')
    expect(document.body.style.overflow).toBe('')
  })
})
