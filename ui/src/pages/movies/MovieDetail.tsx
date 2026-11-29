import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ApiError, client } from '../../api/client'
import type { Movie, PageMovie } from '../../api/types'
import { MonitoredToggle } from '../../components/list'
import { Badge, BadgeRow, TbButton, TbLink } from '../../components/ui'
import { Badge as PillBadge } from '../../components/primitives/badge'
import { genreToneName } from '../../lib/tone-map'
import { DetailShell } from '../detail/DetailShell'

// MovieDetailPage is the Radarr R1 movie detail rendered through the unified
// detail shell (issue #120 part A): a single scrolling page — common action
// row (Add / Refresh & Scan / Search Movie / Interactive Search | Preview
// Rename / Manage Files / History | Edit / Delete), shared hero, the
// conditional Editions section (per-edition monitor toggle), Overview,
// genre pills, Cast + Crew with View Full Crew, the Titles list, the
// Details field grid, and the Files table. The cinematic hero restyle
// (issue #152): the backdrop art (TMDB w1280) + scrim, the overlapping
// poster, the status pill, and the right-side info panel (ratings row +
// TMDB metadata rows) all come through the shell slots. Null fields render
// em-dashes; a keyless TMDB degrades to em-dashes/omitted sections, never
// an error. Buttons without a backend are disabled with a "later phase"
// title (the P7 pattern). The Add action (issue #120 part B) opens the
// existing movie add flow (/movies/add, the demoted deep page).
function humanBytes(n: number): string {
  if (!n) return '0 B'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']
  let v = n
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`
}

const DASH = '—'

// Hero status pill tone (issue #152): Radarr status strings map onto the
// design-system semantic tones (the old CSS-var dot is gone).
function statusPillTone(status: string | undefined): 'success' | 'warning' | 'error' | 'neutral' {
  switch (status) {
    case 'downloaded:monitored':
    case 'downloaded:unmonitored':
      return 'success'
    case 'queued':
      return 'warning'
    case 'missing:monitored':
      return 'error'
    default:
      return 'neutral'
  }
}

export function MovieDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const movieId = Number(id)
  const [movie, setMovie] = useState<Movie | null>(null)
  const [lib, setLib] = useState<Movie[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [authLost, setAuthLost] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  // View Full Crew (issue #152): the collapsed cast grid shows the top six;
  // expanding reveals the rest plus the crew list.
  const [showFullCrew, setShowFullCrew] = useState(false)

  const load = useCallback(async () => {
    if (!movieId || Number.isNaN(movieId)) {
      setError('Unknown movie.')
      return
    }
    try {
      const m = await client.getMovie(movieId)
      setMovie(m)
      setError(null)
      setAuthLost(false)
      // Prev/next navigation (by library order). A failure here must not
      // break the page — the arrows simply don't render.
      client
        .listMovies({})
        .then((page: PageMovie) => setLib(page.items))
        .catch(() => setLib(null))
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setError(`Movie ${movieId} was not found.`)
        return
      }
      if (e instanceof ApiError && e.status === 401) setAuthLost(true)
      setError(e instanceof Error ? e.message : 'failed to load movie')
    }
  }, [movieId])

  useEffect(() => {
    void load()
  }, [load])

  async function searchReleases() {
    if (searching) return
    setSearching(true)
    setStatus(null)
    try {
      const res = await client.runMoviePipeline(movieId)
      setStatus(`Pipeline finished — imported ${res.imported || 'a file'}.`)
      await load()
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'release search failed')
    } finally {
      setSearching(false)
    }
  }

  // Prev/next in library (server) order.
  let prevId: number | null = null
  let nextId: number | null = null
  if (movie && lib) {
    const idx = lib.findIndex((m) => m.ID === movie.ID)
    if (idx > 0) prevId = lib[idx - 1]!.ID
    if (idx >= 0 && idx < lib.length - 1) nextId = lib[idx + 1]!.ID
  }

  const scores = movie?.Scores
  const editions = movie?.Editions ?? []
  const files = movie?.Files ?? []
  const cast = movie?.Cast ?? []
  const crew = movie?.Crew ?? []
  const altTitles = movie?.AlternativeTitles ?? []

  return (
    <DetailShell
      kind="movie"
      pageTestId="movie-detail"
      loading={!movie}
      loadingText="Loading movie…"
      loadingTestId="movie-detail-loading"
      error={!movie ? error : null}
      errorTitle="Movie unavailable"
      errorTestId="movie-detail-error"
      errorTestIdMessage="movie-detail-error-message"
      authLost={authLost}
      onRetry={() => void load()}
      back={{ to: '/movies', label: '← Movies', testId: 'movie-detail-back' }}
      actionsLeft={
        <>
          <TbLink icon="+" label="Add" to="/movies/add" testId="movie-detail-add" />
          <TbButton icon="⟳" label="Refresh & Scan" testId="movie-detail-refresh" onClick={() => void load()} />
          <TbButton
            icon="🔍"
            label="Search Movie"
            testId="movie-detail-search"
            disabled={searching}
            onClick={() => void searchReleases()}
          />
          <TbButton
            icon="🔎"
            label="Interactive Search"
            testId="movie-detail-interactive"
            disabled
            title="Interactive search lands in a later phase"
          />
          <TbButton
            icon="✎"
            label="Preview Rename"
            testId="movie-detail-rename"
            divider
            disabled
            title="Rename preview lands in a later phase"
          />
          <TbButton
            icon="🗀"
            label="Manage Files"
            testId="movie-detail-manage-files"
            disabled
            title="File management lands in a later phase"
          />
          <TbButton
            icon="🕘"
            label="History"
            testId="movie-detail-history"
            disabled
            title="Movie history lands in a later phase"
          />
          <TbButton
            icon="✏"
            label="Edit"
            testId="movie-detail-edit"
            divider
            disabled
            title="Movie editing lands in a later phase"
          />
          <TbButton
            icon="🗑"
            label="Delete"
            testId="movie-detail-delete"
            disabled
            title="Delete lands in a later phase"
          />
        </>
      }
      status={status}
      statusTestId="movie-detail-status"
      title={movie?.Title ?? ''}
      heading={movie ? (movie.Year > 0 ? `${movie.Title} (${movie.Year})` : movie.Title) : undefined}
      heroTestId="movie-detail-header"
      posterUrl={movie?.PosterURL || null}
      posterTestId="movie-detail-poster"
      backdropUrl={movie?.BackdropURL || null}
      statusPill={
        movie?.Status ? (
          <PillBadge tone={statusPillTone(movie.Status)} testId="movie-detail-status-pill">
            {movie.Status}
          </PillBadge>
        ) : null
      }
      infoPanel={
        movie ? (
          <>
            {/* Ratings row: always rendered for movies, so the keyless
                dev stack shows a live (all-dash) card (issue #152). */}
            <div className="detail-panel-ratings" data-testid="movie-detail-scores">
              <span>TMDB {scores?.TmdbPct != null ? `${Math.round(scores.TmdbPct)}%` : DASH}</span>
              <span>IMDb {scores?.Imdb != null ? scores.Imdb.toFixed(1) : DASH}</span>
              <span>RT {scores?.RottenTomatoes != null ? `${Math.round(scores.RottenTomatoes)}%` : DASH}</span>
              <span>MC {scores?.Metacritic != null ? `${Math.round(scores.Metacritic)}` : DASH}</span>
            </div>
            <dl className="detail-panel-meta">
              <div className="detail-panel-row">
                <dt>Release Date</dt>
                <dd data-testid="panel-release-date">{movie.ReleaseDate || DASH}</dd>
              </div>
              <div className="detail-panel-row">
                <dt>Runtime</dt>
                <dd data-testid="panel-runtime">{movie.Runtime ? `${movie.Runtime} min` : DASH}</dd>
              </div>
              <div className="detail-panel-row">
                <dt>Status</dt>
                <dd data-testid="panel-status">{movie.Status || DASH}</dd>
              </div>
              <div className="detail-panel-row">
                <dt>Language</dt>
                <dd data-testid="panel-language">{movie.OriginalLanguage || DASH}</dd>
              </div>
              <div className="detail-panel-row">
                <dt>Studio</dt>
                <dd data-testid="panel-studio">{movie.Studio || DASH}</dd>
              </div>
            </dl>
          </>
        ) : null
      }
      nav={
        movie
          ? {
              prev:
                prevId !== null
                  ? {
                      testId: 'movie-detail-prev',
                      icon: '←',
                      label: 'Previous movie',
                      onClick: () => navigate(`/movies/${prevId}`),
                    }
                  : undefined,
              next:
                nextId !== null
                  ? {
                      testId: 'movie-detail-next',
                      icon: '→',
                      label: 'Next movie',
                      onClick: () => navigate(`/movies/${nextId}`),
                    }
                  : undefined,
            }
          : undefined
      }
      meta={
        movie ? (
          <>
            <BadgeRow>
              <Badge tone={movie.Monitored ? 'ok' : 'default'} testId="badge-monitored">
                {movie.Monitored ? 'Monitored' : 'Unmonitored'}
              </Badge>
              {movie.Certification && <Badge testId="badge-certification">{movie.Certification}</Badge>}
              {movie.Year > 0 && <Badge testId="badge-year">{movie.Year}</Badge>}
              {movie.Runtime ? <Badge testId="badge-runtime">{movie.Runtime} min</Badge> : null}
            </BadgeRow>

            <div style={{ marginTop: '0.6rem' }}>
              <MonitoredToggle
                monitored={movie.Monitored}
                onToggle={async (next) => {
                  await client.setMovieMonitored(movie.ID, next)
                  setMovie({ ...movie, Monitored: next })
                }}
                label={`${movie.Title} monitoring`}
                testId={`movie-mon-${movieId}`}
              />
            </div>
          </>
        ) : null
      }
    >
      {/* Editions — conditional: only with more than one edition (Radarr v6). */}
      {movie && (
        <>
          {editions.length > 1 && (
            <div className="card" data-testid="movie-detail-editions">
              <h3>Editions</h3>
              {editions.map((e) => (
                <div className="edition-row" key={e.ID}>
                  <span className="ed-label">{e.Label}</span>
                  <MonitoredToggle
                    monitored={e.Monitored}
                    onToggle={async (next) => {
                      await client.setMovieEditionMonitored(movie.ID, e.ID, next)
                      setMovie({
                        ...movie,
                        Editions: (movie.Editions ?? []).map((x) =>
                          x.ID === e.ID ? { ...x, Monitored: next } : x,
                        ),
                      })
                    }}
                    label={`${e.Label} edition monitoring`}
                    testId={`edition-mon-${e.ID}`}
                  />
                  <span className="ed-meta">
                    {e.Quality || DASH} · {e.Size ? humanBytes(e.Size) : DASH}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Overview — omitted when there is no text (issue #152: no
              placeholder dash line). */}
          {movie.Overview ? (
            <div className="card" data-testid="movie-detail-overview">
              <h3>Overview</h3>
              <p className="dim">{movie.Overview}</p>
            </div>
          ) : null}

          {/* Genres — tone-mapped duotone pills (issue #147/#152); omitted
              when there are none. */}
          {movie.Genres && movie.Genres.length > 0 && (
            <div className="card" data-testid="movie-detail-genres">
              <h3>Genres</h3>
              <div className="genre-pills">
                {movie.Genres.map((g) => (
                  <PillBadge key={g} tone={genreToneName(g)}>
                    {g}
                  </PillBadge>
                ))}
              </div>
            </div>
          )}

          {/* Cast + Crew — the collapsed grid shows the top six cast;
              View Full Crew expands the rest plus the crew list
              (issue #152). Omitted when there are no credits at all. */}
          {(cast.length > 0 || crew.length > 0) && (
            <div className="card" data-testid="movie-detail-credits">
              <h3>Cast &amp; Crew</h3>
              <div className="credit-list" data-testid="movie-detail-cast">
                {cast.slice(0, showFullCrew ? undefined : 6).map((c, i) => (
                  <div className="credit-entry" data-testid="credit-entry" key={`cast-${c.Name}-${i}`}>
                    <span className="credit-name">{c.Name}</span>{' '}
                    <span className="credit-role">→ {c.Role || DASH}</span>
                  </div>
                ))}
              </div>
              {(cast.length > 6 || crew.length > 0) && (
                <button
                  className="ghost small"
                  type="button"
                  data-testid="movie-detail-view-crew"
                  onClick={() => setShowFullCrew(!showFullCrew)}
                >
                  {showFullCrew ? 'Hide Full Crew' : 'View Full Crew'}
                </button>
              )}
              {showFullCrew && crew.length > 0 && (
                <div style={{ marginTop: '0.6rem' }} data-testid="movie-detail-crew">
                  <h4>Crew</h4>
                  <div className="credit-list">
                    {crew.map((c, i) => (
                      <div className="credit-entry" data-testid="credit-entry" key={`crew-${c.Name}-${i}`}>
                        <span className="credit-name">{c.Name}</span>{' '}
                        <span className="credit-role">→ {c.Job || DASH}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Details — the file/catalog field grid (status, language,
              studio and genres moved to the hero panel / pills, issue
              #152). */}
          <div className="card" data-testid="movie-detail-fields">
            <h3>Details</h3>
            <div className="field-grid">
              <div>
                <span className="fg-label">Path</span>
                <span className="fg-value" data-testid="field-path">
                  {movie.Path ?? DASH}
                </span>
              </div>
              <div>
                <span className="fg-label">Quality Profile</span>
                <span className="fg-value" data-testid="field-quality">
                  {movie.QualityProfile || DASH}
                </span>
              </div>
              <div>
                <span className="fg-label">Size</span>
                <span className="fg-value" data-testid="field-size">
                  {movie.Size ? humanBytes(movie.Size) : DASH}
                </span>
              </div>
              <div>
                <span className="fg-label">Collection</span>
                <span className="fg-value" data-testid="field-collection">
                  {movie.CollectionName ?? DASH}
                </span>
              </div>
            </div>
          </div>

          {/* Files table */}
          <div className="card" data-testid="movie-detail-files">
            <h3>Files</h3>
            {files.length === 0 ? (
              <p className="dim" data-testid="movie-detail-files-empty">
                No files yet.
              </p>
            ) : (
              <table className="import-table" data-testid="movie-detail-files-table">
                <thead>
                  <tr>
                    <th>Relative Path</th>
                    <th>Video Codec</th>
                    <th>Audio Info</th>
                    <th>Size</th>
                    <th>Languages</th>
                    <th>Quality</th>
                    <th>Release Group</th>
                    <th>Formats</th>
                  </tr>
                </thead>
                <tbody>
                  {files.map((f, i) => (
                    <tr key={`${f.RelativePath}-${i}`} data-testid={`file-row-${i}`}>
                      <td>{f.RelativePath}</td>
                      <td>{f.VideoCodec || DASH}</td>
                      <td>{f.AudioInfo || DASH}</td>
                      <td>{humanBytes(f.Size)}</td>
                      <td>{f.Languages && f.Languages.length > 0 ? f.Languages.join(', ') : DASH}</td>
                      <td>{f.Quality || DASH}</td>
                      <td>{f.ReleaseGroup || DASH}</td>
                      <td>{f.Formats && f.Formats.length > 0 ? f.Formats.join(', ') : DASH}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Alternative titles — unchanged (issue #152 keeps it a card). */}
          {altTitles.length > 0 && (
            <div className="card" data-testid="movie-detail-titles">
              <h3>Titles</h3>
              <div className="credit-list">
                {altTitles.map((t, i) => (
                  <div key={`${t.Title}-${i}`}>
                    <span className="credit-name">{t.Title}</span>{' '}
                    <span className="credit-role">→ {t.Type || DASH}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </DetailShell>
  )
}
