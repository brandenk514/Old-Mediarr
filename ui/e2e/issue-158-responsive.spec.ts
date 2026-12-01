// issue #158 — responsive content surfaces: detail page (768 tier), poster
// grids (480 tier), and the Discover rows (480 tier).
//
// Self-contained: every /api/v1/** request is fulfilled from the fixtures
// below, so the spec runs against whatever serves the built UI (the CI
// compose stack or a local `vite preview`) without a seeded database.
//
// Viewports: 768×1024 = the 768px tier (detail layout), 375×667 = the 480px
// tier (small phones). jsdom cannot verify these layout outcomes — this spec
// is the viewport-level evidence for the acceptance criteria.

import { expect, test, type Locator, type Page } from '@playwright/test'

// ---- fixtures (wire shapes, cf. src/api/types.gen.ts) -------------------------

const movie = (id: number, title: string) => ({
  ID: id,
  Title: title,
  Year: 2021,
  QualityProfile: 'HD',
  Monitored: true,
  Status: 'monitored',
  AddedAt: '2026-11-01T00:00:00Z',
  Tags: [],
  RootFolder: '',
  PosterURL: '',
  BackdropURL: '',
  Path: '',
  Scores: null,
  Editions: [],
  Files: [
    {
      Path: '/data/Inception 2021 1080p.mkv',
      Quality: 'HD-1080p',
      Size: 1234567,
      AddedAt: '2026-11-02T00:00:00Z',
    },
  ],
  Cast: [],
  Crew: [],
  AlternativeTitles: [],
})

const series = (id: number, title: string) => ({
  ID: id,
  Title: title,
  Year: 2019,
  Network: 'HBO',
  Monitored: true,
  Status: 'monitored',
  AddedAt: '2026-10-15T00:00:00Z',
  PosterURL: '',
  Overview: 'A test series.',
  Seasons: [],
})

const artist = (id: number, name: string) => ({
  ID: id,
  Name: name,
  Type: 'Person',
  Monitored: true,
  AddedAt: '2026-10-01T00:00:00Z',
  PosterURL: '',
  Albums: [],
})

// Wire shape of GET /api/v1/books: Book embeds the books-domain Title struct,
// whose fields promote into the top level — the book's display name is
// `Name` (NOT a `Title` string), per internal/domains/books/model.go.
const book = (id: number, name: string, author: string) => ({
  ID: id,
  Name: name,
  AuthorID: 1,
  Monitored: true,
  AddedAt: '2026-09-01T00:00:00Z',
  AuthorName: author,
  HasFile: false,
  Format: '',
  PosterURL: '',
})

const MOVIES = [movie(7, 'Mystery'), movie(8, 'Atlas'), movie(9, 'Drift'), movie(10, 'Comet')]
const SERIES = [series(1, 'The Test Series')]
const ARTISTS = [artist(1, 'H Music')]
const BOOKS = [book(1, 'A Book', 'A. Author'), book(2, 'Other Book', 'A. Author')]

const dashboard = {
  libraries: [
    { kind: 'movie', label: 'Movies', count: 4, wants: 1, queue: 1 },
    { kind: 'tv', label: 'TV', count: 1, wants: 0, queue: 0 },
    { kind: 'music', label: 'Music', count: 1, wants: 0, queue: 0 },
    { kind: 'book', label: 'Books', count: 2, wants: 0, queue: 0 },
  ],
  totals: { libraries: 8, wants: 1, queue: 1 },
  recent_history: [
    { kind: 'music', name: 'H Music', event: 'download', detail: 'A Release', at: '2026-11-27T12:00:00Z' },
  ],
  recent_queue: [],
  indexers: [],
  generated_at: '2026-11-30T12:00:00Z',
}

const discoverItem = (kind: string, sourceId: number, title: string, subtitle = '') => ({
  kind,
  sourceId,
  title,
  year: 2021,
  subtitle,
  posterUrl: '',
  date: '',
})

const discover = {
  trending: [
    discoverItem('movie', 7, 'Trending Movie', 'Studio A'),
    discoverItem('tv', 1, 'Trending Series', 'HBO'),
    discoverItem('music', 1, 'Trending Album', 'H Music'),
    discoverItem('movie', 12, 'Trending Movie B', 'Studio B'),
    discoverItem('movie', 13, 'Trending Movie C', 'Studio C'),
  ],
  upcoming: [discoverItem('movie', 20, 'Upcoming Movie'), discoverItem('tv', 5, 'Upcoming Series')],
  newReleases: [discoverItem('movie', 30, 'New Release'), discoverItem('tv', 6, 'New Series')],
  unavailable: [],
}

const movieStats = {
  MovieCount: 4,
  FileCount: 3,
  MonitoredCount: 3,
  UnmonitoredCount: 1,
  TotalSize: 1000,
}

// ---- auth + navigation ---------------------------------------------------------
//
// The token lives in a module variable (never in storage), so a full page
// load drops it: every test logs in on /login and navigates client-side
// (SPA) from there. At both viewports used here (≤768) the navigation
// surface is the bottom tab bar (slice 1 of issue #158).

async function login(page: Page) {
  page.on('console', (m) => console.log('[spec-console]', m.type(), m.text().slice(0, 200)))
  page.on('pageerror', (e) => console.log('[spec-pageerror]', String(e).slice(0, 300)))
  await page.goto('/login')
  await page.getByLabel('Username').fill('tester')
  await page.locator('input[type="password"]').fill('password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  // Login lands on home → the Discover page; the tab bar is the shell.
  await page.getByTestId('bottom-tab-bar').waitFor()
}

/** Navigate (SPA) to the Movies list via the bottom tab bar. */
async function toMoviesList(page: Page) {
  await page.locator('.tabbar-row').getByRole('link', { name: 'Movies' }).click()
  await page.getByTestId('movies-grid').waitFor()
}

// ---- API mocking ---------------------------------------------------------------

// Playwright has no bulk bounding-box helper; collect per index.
async function allBoxes(page: Page, selector: string) {
  const els = page.locator(selector)
  const n = await els.count()
  const out: NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>[] = []
  for (let i = 0; i < n; i++) {
    const b = await els.nth(i).boundingBox()
    if (b) out.push(b)
  }
  return out
}

function fulfillApi(page: Page) {
  const json = (body: unknown) =>
    ({
      status: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  void page.route('**/api/v1/**', (route) => {
    const p = new URL(route.request().url()).pathname
    switch (p) {
      case '/api/v1/auth/me':
        return route.fulfill(json({ username: 'tester', role: 'admin' }))
      case '/api/v1/auth/login':
        return route.fulfill(
          json({ token: 'e2e-token', user: 'tester', role: 'admin', token_prefix: 'e2e' }),
        )
      case '/api/v1/backdrops':
        return route.fulfill(json([]))
      case '/api/v1/movies':
        return route.fulfill(json({ items: MOVIES, total: MOVIES.length, page: 1, page_size: 50 }))
      case '/api/v1/movies/stats':
        return route.fulfill(json(movieStats))
      case '/api/v1/movies/7':
        return route.fulfill(json(movie(7, 'Mystery')))
      case '/api/v1/tv':
        return route.fulfill(json({ items: SERIES, total: 1, page: 1, page_size: 50 }))
      case '/api/v1/music/artists':
        return route.fulfill(json({ items: ARTISTS, total: 1, page: 1, page_size: 50 }))
      case '/api/v1/books':
        return route.fulfill(json(BOOKS))
      case '/api/v1/discover':
        return route.fulfill(json(discover))
      case '/api/v1/dashboard':
        return route.fulfill(json(dashboard))
      default:
        // Unknown API calls degrade gracefully in the UI (per-cell notes,
        // hidden arrows); log them so a fixture gap is visible in the run.
        console.log(`[158-e2e] unmocked API call: ${p}`)
        return route.fulfill(json({ items: [], total: 0, page: 1, page_size: 50 }))
    }
  })
}

// ---- tests ---------------------------------------------------------------------

// AC2: no horizontal page overflow on a content surface at narrow widths.
async function expectNoPageOverflow(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
}

test.describe('detail page — 768 tier (768×1024)', () => {
  test.use({ viewport: { width: 768, height: 1024 } })

  test('hero stacks, the metadata card drops below the body sections, the action row does not wrap', async ({
    page,
  }) => {
    fulfillApi(page)
    await login(page)
    await toMoviesList(page)
    // The poster card is a button that opens the detail page (the card's
    // hover actions carry the title in their aria-labels, so target the
    // card's open button by testid).
    await page.getByTestId('movie-card-7-open').click()
    await page.getByTestId('movie-detail').waitFor()

    // Poster above the title column (the hero body is a column at this tier).
    const poster = (await page.getByTestId('movie-detail-poster').boundingBox())!
    const title = (await page.getByTestId('detail-hero-title').boundingBox())!
    expect(poster.y).toBeLessThan(title.y)

    // The metadata card is OUT of the hero and below the body sections
    // (the files card is the last body section on the movie page).
    const hero = (await page.getByTestId('detail-hero').boundingBox())!
    const panel = (await page.getByTestId('detail-hero-panel').boundingBox())!
    const files = (await page.getByTestId('movie-detail-files').boundingBox())!
    expect(panel.y).toBeGreaterThan(hero.y + hero.height)
    expect(panel.y).toBeGreaterThan(files.y)
    // Full-width below placement (the desktop panel is 15rem = 240px).
    expect(panel.width).toBeGreaterThan(300)

    // The action row stays a single row (nowrap; it scrolls instead of
    // wrapping): every button shares one y.
    const boxes = await allBoxes(page, '.detail-actions .toolbar button')
    expect(boxes.length).toBeGreaterThanOrEqual(2)
    const ys = new Set(boxes.map((b) => Math.round(b.y)))
    expect(ys.size).toBe(1)

    // No horizontal page overflow at 768 (AC2).
    await expectNoPageOverflow(page)
  })
})

test.describe('poster grid — 480 tier (375×667)', () => {
  test.use({ viewport: { width: 375, height: 667 } })

  test('2-up grid, single-row scrollable toolbar, no page overflow', async ({ page }) => {
    fulfillApi(page)
    await login(page)
    await toMoviesList(page)

    // 2-up: the first four grid cells form exactly two columns (x-bucketed).
    // (The #150 grids render the primitive PosterCard — one wrapper div per
    // item inside .poster-grid — not the legacy .poster-card class.)
    const cells = page.locator('.poster-grid > div')
    await cells.first().waitFor()
    expect(await cells.count()).toBeGreaterThanOrEqual(4)
    const xs = new Set<number>()
    for (let i = 0; i < 4; i++) {
      const b = (await cells.nth(i).boundingBox())!
      xs.add(Math.round(b.x / 10))
    }
    expect(xs.size).toBe(2)

    // The list toolbar is a single row that scrolls horizontally (nowrap +
    // overflow-x auto) instead of wrapping or clipping (AC3's mechanism).
    const toolbar = page.locator('.toolbar').first()
    const styles = await toolbar.evaluate((el) => {
      const cs = getComputedStyle(el)
      return { overflowX: cs.overflowX, flexWrap: cs.flexWrap }
    })
    expect(styles.overflowX).toBe('auto')
    expect(styles.flexWrap).toBe('nowrap')
    // Every button of THIS toolbar shares one row. Scoped to direct
    // .tb-group children: the bulk-actions toolbar also carries the
    // view-toggle controls (nested deeper), which sit below the row.
    const groupBtns = toolbar.locator('.tb-group > button')
    const btnCount = await groupBtns.count()
    expect(btnCount).toBeGreaterThanOrEqual(2)
    const btnYs = new Set<number>()
    for (let i = 0; i < btnCount; i++) {
      const b = (await groupBtns.nth(i).boundingBox())!
      btnYs.add(Math.round(b.y))
    }
    expect(
      btnYs.size,
      `toolbar button y values: ${JSON.stringify([...btnYs])}`,
    ).toBeLessThanOrEqual(1)

    // No horizontal page overflow at 375 (AC2).
    await expectNoPageOverflow(page)
  })
})

test.describe('poster grid — 768 tier (768×1024)', () => {
  test.use({ viewport: { width: 768, height: 1024 } })

  test('3-up grid, no page overflow', async ({ page }) => {
    fulfillApi(page)
    await login(page)
    await toMoviesList(page)

    // 768 sits under the 800px tier: three columns. The four cells span
    // exactly three x-positions (row two starts under column one).
    const cells = page.locator('.poster-grid > div')
    await cells.first().waitFor()
    expect(await cells.count()).toBeGreaterThanOrEqual(4)
    const xs = new Set<number>()
    for (let i = 0; i < 4; i++) {
      const b = (await cells.nth(i).boundingBox())!
      xs.add(Math.round(b.x / 10))
    }
    expect(xs.size).toBe(3)

    await expectNoPageOverflow(page)
  })
})

test.describe('discover rows — 480 tier (375×667)', () => {
  test.use({ viewport: { width: 375, height: 667 } })

  test('KPI strip is 2-up, rows scroll horizontally, activity cards stay 288px wide', async ({
    page,
  }) => {
    fulfillApi(page)
    await login(page)
    // Login lands on the Discover page (home redirect).
    await page.getByTestId('discover-row-trending').waitFor()

    // KPI strip: explicit 2-up grid (5 cards → 2 + 2 + 1): the first two
    // share a row, the third starts the next row.
    const kpi = page.locator('.discover-kpi')
    await kpi.waitFor()
    const display = await kpi.evaluate((el) => getComputedStyle(el).display)
    expect(display).toBe('grid')
    const cards = kpi.locator('> *')
    const b0 = (await cards.nth(0).boundingBox())!
    const b1 = (await cards.nth(1).boundingBox())!
    const b2 = (await cards.nth(2).boundingBox())!
    expect(Math.abs(b0.y - b1.y)).toBeLessThan(5)
    expect(b2.y).toBeGreaterThan(b0.y + b0.height / 2)

    // A row track is the scroll container: content overflows horizontally.
    const track = page.getByRole('group', { name: 'Trending' })
    const { scrollWidth, clientWidth } = await track.evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }))
    expect(scrollWidth).toBeGreaterThan(clientWidth)

    // Landscape activity cards keep their fixed 18rem (288px) width —
    // legible at 375 instead of compressing to the available width.
    const activity = (
      await page.getByTestId('discover-card-recentActivity-history-0').boundingBox()
    )!
    expect(activity.width).toBeGreaterThanOrEqual(287)

    // No horizontal page overflow at 375 (AC2).
    await expectNoPageOverflow(page)
  })
})

test.describe('discover rows — 768 tier (768×1024)', () => {
  test.use({ viewport: { width: 768, height: 1024 } })

  test('KPI strip is the wrapping flex row (the 2-up grid is the 480 tier only)', async ({
    page,
  }) => {
    fulfillApi(page)
    await login(page)
    // Login lands on the Discover page (home redirect).
    const kpi = page.getByTestId('discover-kpi')
    await kpi.waitFor()
    const display = await kpi.evaluate((el) => getComputedStyle(el).display)
    expect(display).toBe('flex')

    // No horizontal page overflow at 768 (AC2).
    await expectNoPageOverflow(page)
  })
})
