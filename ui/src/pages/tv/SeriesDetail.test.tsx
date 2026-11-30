import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { client } from '../../api/client'
import type { Episode, Series } from '../../api/types'
import { SeriesDetailPage } from './SeriesDetail'

// Page test for the P2 series detail: badge header (the metadata the API
// carries), TheTVDB credit line, season accordions with per-episode toggles,
// and the toolbar's Search Monitored wired to the P2 search endpoint.
vi.mock('../../api/client', () => ({
  ApiError: class ApiError extends Error {
    status: number
    constructor(status: number, body: string) {
      super(body)
      this.status = status
    }
  },
  client: {
    getSeries: vi.fn(),
    listEpisodes: vi.fn(),
    setEpisodeMonitored: vi.fn(),
    setSeasonMonitored: vi.fn(),
    addEpisode: vi.fn(),
    searchMissingEpisodes: vi.fn(),
  },
}))

function fullSeries(over: Partial<Series> = {}): Series {
  return {
    ID: 1,
    TVDBID: 1000,
    TMDBID: 2000,
    Title: 'Breaking Bad',
    Year: 2008,
    QualityProfile: 'HD-1080p',
    Monitored: true,
    SeriesType: 'standard',
    SeasonFolder: false,
    Tags: ['scifi'],
    AddedAt: '2026-01-01T00:00:00Z',
    ...over,
  }
}

function ep(id: number, season: number, number: number, title = 'Pilot', monitored = true): Episode {
  return { ID: id, SeriesID: 1, Season: season, Episode: number, Title: title, Monitored: monitored, AddedAt: '' }
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={['/tv/1']}>
      <Routes>
        <Route path="/tv/:id" element={<SeriesDetailPage />} />
        <Route path="/tv" element={<div data-testid="tv-landing">TV library</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(client.getSeries).mockResolvedValue(
    fullSeries({ Tags: ['scifi'], SeasonFolder: true }),
  )
  vi.mocked(client.listEpisodes).mockResolvedValue([
    ep(11, 1, 1, 'Pilot'),
    ep(12, 1, 2, 'Cat in the Bag…'),
    ep(21, 2, 1, '…'),
  ])
  vi.mocked(client.addEpisode).mockResolvedValue({ id: 99 })
  vi.mocked(client.searchMissingEpisodes).mockResolvedValue({ searched: 3 })
  vi.mocked(client.setEpisodeMonitored).mockResolvedValue({ id: 11, monitored: false })
  vi.mocked(client.setSeasonMonitored).mockResolvedValue({ id: 1, monitored: false })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('SeriesDetailPage (P2)', () => {
  it('renders the badge header and TheTVDB credit', async () => {
    renderDetail()
    expect(await screen.findByTestId('series-detail-header')).toBeInTheDocument()
    expect(screen.getByTestId('badge-monitored')).toHaveTextContent('Monitored')
    expect(screen.getByTestId('badge-quality')).toHaveTextContent('HD-1080p')
    expect(screen.getByTestId('badge-type')).toHaveTextContent('Standard')
    expect(screen.getByTestId('badge-season-folder')).toBeInTheDocument()
    expect(screen.getByTestId('badge-tag-scifi')).toHaveTextContent('scifi')
    expect(screen.getByTestId('series-detail-meta')).toHaveTextContent('TheTVDB')
  })

  // Cinematic hero (issue #152): art, status pill, info panel and the
  // #157 enrichment sections.

  const enrichedSeries = () =>
    fullSeries({
      PosterURL: 'http://example.com/poster.jpg',
      BackdropURL: 'http://example.com/backdrop.jpg',
      Overview: 'A chemistry teacher turns meth kingpin.',
      Genres: ['Drama', 'Crime'],
      Keywords: ['drug war', 'new mexico'],
      Status: 'Ended',
      OriginalLanguage: 'en',
      Network: 'AMC',
      FirstAirDate: '2008-01-20',
      ProductionCountries: ['United States'],
      Scores: { TmdbPct: 89 },
      ImdbID: 'tt0903747',
      Cast: [
        { Name: 'Bryan Cranston', Role: 'Walter White' },
        { Name: 'Anna Torv', Role: 'Skyler White' },
      ],
      Crew: [
        { Name: 'Vince Gilligan', Job: 'Creator' },
        { Name: 'Neil Strauss', Job: 'Director' },
      ],
    })

  it('renders the hero art, status pill and info panel when enriched', async () => {
    vi.mocked(client.getSeries).mockResolvedValue(enrichedSeries())
    renderDetail()
    await screen.findByTestId('series-detail')

    // Backdrop art + scrim in the hero; poster in the poster box.
    const hero = screen.getByTestId('series-detail-header')
    expect(hero.querySelector('.detail-hero-backdrop img')).toHaveAttribute(
      'src',
      'http://example.com/backdrop.jpg',
    )
    expect(screen.getByTestId('series-detail-poster').querySelector('img')).toHaveAttribute(
      'src',
      'http://example.com/poster.jpg',
    )

    // Status pill: the Series `Status` field (never a rating).
    expect(screen.getByTestId('detail-hero-status')).toHaveTextContent('Ended')

    // Info panel: the TMDB vote % and the IMDb id as an id (linked, never
    // rendered as a rating) plus the per-kind metadata rows.
    const panel = screen.getByTestId('detail-hero-panel')
    expect(panel).toHaveTextContent('TMDB 89%')
    const imdbLink = panel.querySelector('a[href="https://www.imdb.com/title/tt0903747/"]')
    expect(imdbLink).toHaveTextContent('tt0903747')
    expect(panel).toHaveTextContent('2008-01-20')
    expect(panel).toHaveTextContent('en')
    expect(panel).toHaveTextContent('AMC')
    expect(panel).toHaveTextContent('United States')
  })

  it('omits the enrichment sections keyless but keeps a live ratings row', async () => {
    renderDetail()
    await screen.findByTestId('series-detail')
    // No status → no status pill. No overview/genres/keywords/credits data
    // → their sections are omitted (no placeholder lines).
    expect(screen.queryByTestId('detail-hero-status')).not.toBeInTheDocument()
    expect(screen.queryByTestId('series-detail-overview')).not.toBeInTheDocument()
    expect(screen.queryByTestId('series-detail-genres')).not.toBeInTheDocument()
    expect(screen.queryByTestId('series-detail-keywords')).not.toBeInTheDocument()
    expect(screen.queryByTestId('series-detail-credits')).not.toBeInTheDocument()
    // The ratings row is still live (all dashes) so the keyless dev stack
    // shows the e2e-observable ratings card.
    expect(screen.getByTestId('series-detail-scores')).toHaveTextContent('—')
    expect(screen.getByTestId('detail-hero-panel')).toHaveTextContent('—')
  })

  it('renders TV cast + crew behind View Full Crew (issue #157/#152)', async () => {
    vi.mocked(client.getSeries).mockResolvedValue(enrichedSeries())
    const user = userEvent.setup()
    renderDetail()
    await screen.findByTestId('series-detail-credits')

    expect(screen.getByTestId('series-detail-cast')).toHaveTextContent('Bryan Cranston → Walter White')
    // Collapsed: the crew list is hidden behind the toggle.
    expect(screen.queryByTestId('series-detail-crew')).not.toBeInTheDocument()
    await user.click(screen.getByTestId('series-detail-view-crew'))
    expect(await screen.findByTestId('series-detail-crew')).toHaveTextContent('Vince Gilligan → Creator')
  })

  it('collapses seasons by default and expands them on click', async () => {
    const user = userEvent.setup()
    renderDetail()
    const season = await screen.findByTestId('season-1')
    // Collapsed: the S1E1 row is not rendered yet.
    expect(screen.queryByTestId('episode-11')).not.toBeInTheDocument()
    const header = within(season).getByTestId('season-toggle-1')
    expect(header).toHaveTextContent('Season 1')
    expect(header).toHaveTextContent('2 episodes')

    await user.click(screen.getByTestId('season-toggle-1'))
    const open = await screen.findByTestId('episode-11')
    expect(open).toBeInTheDocument()
    expect(screen.getByText('Pilot')).toBeInTheDocument()

    // Collapse again.
    await user.click(screen.getByTestId('season-toggle-1'))
    await screen.findByTestId('season-1')
    expect(screen.queryByTestId('episode-11')).not.toBeInTheDocument()
  })

  it('toggles per-episode monitoring', async () => {
    const user = userEvent.setup()
    renderDetail()
    await screen.findByTestId('season-1')
    await user.click(screen.getByTestId('season-toggle-1'))
    await user.click(await screen.findByTestId('episode-mon-11'))
    expect(client.setEpisodeMonitored).toHaveBeenCalledWith(1, 1, 1, false)
  })

  // Season-level monitor (issue #152): seasons are implicit server-side —
  // SetSeasonMonitored fans out to every known episode of the season — so
  // the toggle state is derived from the episode rows: a season reads
  // "monitored" only when ALL of its episodes are monitored.

  it('toggles season-level monitoring for a fully monitored season', async () => {
    const user = userEvent.setup()
    renderDetail()
    const header = await screen.findByTestId('season-toggle-1')
    expect(header).toHaveTextContent('Season 1')
    // Both S1 episodes are monitored → the season toggle starts ON.
    const seasonToggle = screen.getByTestId('season-mon-1')
    expect(seasonToggle).toHaveAttribute('aria-pressed', 'true')
    await user.click(seasonToggle)
    expect(client.setSeasonMonitored).toHaveBeenCalledWith(1, 1, false)
  })

  it('reads a partially monitored season as unmonitored and monitors it whole', async () => {
    vi.mocked(client.listEpisodes).mockResolvedValue([
      ep(11, 1, 1, 'Pilot'),
      ep(12, 1, 2, 'Cat in the Bag…', false),
      ep(21, 2, 1, '…'),
    ])
    const user = userEvent.setup()
    renderDetail()
    await screen.findByTestId('season-1')
    const seasonToggle = screen.getByTestId('season-mon-1')
    expect(seasonToggle).toHaveAttribute('aria-pressed', 'false')
    await user.click(seasonToggle)
    expect(client.setSeasonMonitored).toHaveBeenCalledWith(1, 1, true)
  })

  it('Search Monitored calls the P2 endpoint and reports the count', async () => {
    const user = userEvent.setup()
    renderDetail()
    await screen.findByTestId('series-detail-header')
    await user.click(screen.getByTestId('detail-search'))
    expect(await screen.findByTestId('series-detail-status')).toHaveTextContent(
      'Started search for 3 missing episodes',
    )
    expect(client.searchMissingEpisodes).toHaveBeenCalledWith(1)
  })

  it('shows an empty state when the series has no episodes', async () => {
    vi.mocked(client.listEpisodes).mockResolvedValue([])
    renderDetail()
    expect(await screen.findByTestId('series-detail-no-episodes')).toHaveTextContent('No episodes yet')
  })
})

describe('SeriesDetailPage (in-detail Add Episode)', () => {
  it('the toolbar exposes an Add Episode action in the shared action row', async () => {
    renderDetail()
    await screen.findByTestId('season-1')
    const actions = screen.getByTestId('detail-actions')
    expect(actions).toContainElement(screen.getByTestId('series-detail-add-episode'))
  })

  it('opens the modal with season 1, episode 1, monitored defaults', async () => {
    const user = userEvent.setup()
    renderDetail()
    await screen.findByTestId('season-1')
    await user.click(screen.getByTestId('series-detail-add-episode'))
    const modal = await screen.findByTestId('add-episode-modal')
    expect(within(modal).getByTestId('add-episode-season')).toHaveValue(1)
    expect(within(modal).getByTestId('add-episode-episode')).toHaveValue(1)
    expect(within(modal).getByTestId('add-episode-monitored')).toBeChecked()
  })

  it('submits the episode through addEpisode, reports it in the status line and refreshes episodes', async () => {
    const user = userEvent.setup()
    renderDetail()
    await screen.findByTestId('season-1')
    await user.click(screen.getByTestId('series-detail-add-episode'))
    await screen.findByTestId('add-episode-modal')

    await user.clear(screen.getByTestId('add-episode-season'))
    await user.type(screen.getByTestId('add-episode-season'), '2')
    await user.clear(screen.getByTestId('add-episode-episode'))
    await user.type(screen.getByTestId('add-episode-episode'), '3')
    await user.type(screen.getByTestId('add-episode-title'), 'Finale')
    await user.click(screen.getByTestId('add-episode-button'))

    expect(client.addEpisode).toHaveBeenCalledWith(1, {
      season: 2,
      episode: 3,
      title: 'Finale',
      monitored: true,
    })
    expect(screen.queryByTestId('add-episode-modal')).not.toBeInTheDocument()
    expect(await screen.findByTestId('series-detail-status')).toHaveTextContent('Added S2E3')
    expect(client.listEpisodes).toHaveBeenCalledTimes(2)
  })

  it('omits the optional title and air date when left blank', async () => {
    const user = userEvent.setup()
    renderDetail()
    await screen.findByTestId('season-1')
    await user.click(screen.getByTestId('series-detail-add-episode'))
    await screen.findByTestId('add-episode-modal')
    await user.click(screen.getByTestId('add-episode-button'))
    expect(client.addEpisode).toHaveBeenCalledWith(1, { season: 1, episode: 1, monitored: true })
  })

  it('sends monitored: false when the toggle is unchecked', async () => {
    const user = userEvent.setup()
    renderDetail()
    await screen.findByTestId('season-1')
    await user.click(screen.getByTestId('series-detail-add-episode'))
    await screen.findByTestId('add-episode-modal')
    await user.click(screen.getByTestId('add-episode-monitored'))
    await user.click(screen.getByTestId('add-episode-button'))
    expect(client.addEpisode).toHaveBeenCalledWith(1, { season: 1, episode: 1, monitored: false })
  })

  it('keeps the modal open and shows the API error in the modal and status line on failure', async () => {
    vi.mocked(client.addEpisode).mockRejectedValue(new Error('episode already exists'))
    const user = userEvent.setup()
    renderDetail()
    await screen.findByTestId('season-1')
    await user.click(screen.getByTestId('series-detail-add-episode'))
    await screen.findByTestId('add-episode-modal')
    await user.click(screen.getByTestId('add-episode-button'))
    expect(await screen.findByTestId('add-episode-error')).toHaveTextContent('episode already exists')
    expect(screen.getByTestId('add-episode-modal')).toBeInTheDocument()
    expect(await screen.findByTestId('series-detail-status')).toHaveTextContent('episode already exists')
  })
})
