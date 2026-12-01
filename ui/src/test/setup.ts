import '@testing-library/jest-dom/vitest'

// jsdom does not implement window.matchMedia (issue #123's useMediaQuery
// relies on it for the responsive shell). Assign a desktop-default,
// non-matching mock directly — NOT via vi.stubGlobal — so a test file's own
// vi.stubGlobal stub records this function as the original and
// vi.unstubAllGlobals() restores exactly it.
window.matchMedia =
  window.matchMedia ??
  ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }))

// jsdom does not implement Element.prototype.scrollIntoView (the responsive
// tab rows call it to keep the active tab in view, issue #158). Install a
// no-op polyfill so the app code runs; tests that assert the scroll behavior
// spy on it (the spy replaces this no-op and mockRestore puts it back).
if (typeof Element !== 'undefined' && !('scrollIntoView' in Element.prototype)) {
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    value: () => {},
    configurable: true,
    writable: true,
  })
}
