import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TabRow } from './tab-row'

const TABS = [
  { slug: 'one', label: 'One', to: '/x/one' },
  { slug: 'two', label: 'Two', to: '/x/two' },
  { slug: 'three', label: 'Three', to: '/x/three' },
]

// jsdom has no real matchMedia; each test stubs it (the useMediaQuery test
// pattern): matches: false = the row (above 640), true = the select
// fallback (the reference's mobile treatment).
function stubMatchMedia(matches: boolean) {
  const mql = {
    matches,
    media: '(max-width: 640px)',
    addEventListener: () => {},
    removeEventListener: () => {},
  }
  vi.stubGlobal('matchMedia', vi.fn(() => mql))
}

// #158: the tab row scrolls horizontally (the overflow-x-auto wrapper), and
// the active tab is kept in view (scrollIntoView) on mount and on change —
// a deep-link to /settings/general must not land with an off-screen tab.
describe('TabRow (active tab kept in view, #158)', () => {
  let scrollIntoView: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    // The global setup polyfills the no-op scrollIntoView (jsdom lacks it);
    // the spy replaces it so the behavior is observable.
    scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
  })

  afterEach(() => {
    scrollIntoView.mockRestore()
    vi.unstubAllGlobals()
  })

  it('brings the active tab into view on mount when a later tab is active', async () => {
    stubMatchMedia(false)
    render(
      <TabRow
        tabs={TABS}
        activeSlug="three"
        onNavigate={() => {}}
        ariaLabel="Test sections"
        testIdPrefix="test-nav"
      />,
    )
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1))
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })
  })

  it('scrolls the new active tab into view when the active tab changes', async () => {
    stubMatchMedia(false)
    const onNavigate = vi.fn()
    const { rerender } = render(
      <TabRow
        tabs={TABS}
        activeSlug="one"
        onNavigate={onNavigate}
        ariaLabel="Test sections"
        testIdPrefix="test-nav"
      />,
    )
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1))

    // Clicking a tab calls onNavigate (the page does the routing); the
    // active prop is what the effect tracks.
    await userEvent.setup().click(screen.getByTestId('test-nav-two'))
    expect(onNavigate).toHaveBeenCalledWith('/x/two')
    rerender(
      <TabRow
        tabs={TABS}
        activeSlug="two"
        onNavigate={onNavigate}
        ariaLabel="Test sections"
        testIdPrefix="test-nav"
      />,
    )
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(2))
  })

  it('keeps the select fallback below 640 (no row, no scroll call)', async () => {
    stubMatchMedia(true)
    render(
      <TabRow
        tabs={TABS}
        activeSlug="two"
        onNavigate={() => {}}
        ariaLabel="Test sections"
        testIdPrefix="test-nav"
      />,
    )
    // The #154 mobile fallback: a select instead of the row.
    const select = await screen.findByRole('combobox')
    expect(select).toBeInTheDocument()
    expect(screen.queryByTestId('test-nav')).not.toBeInTheDocument()
    expect(scrollIntoView).not.toHaveBeenCalled()
  })
})
