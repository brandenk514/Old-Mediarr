// Maps an upstream TMDB artwork URL onto the same-origin image proxy
// (issues #155 / #149).
//
// Wire convention (#149, docs/openapi.md): persisted URL fields (PosterURL /
// BackdropURL and the /api/v1/backdrops list) carry UPSTREAM TMDB URLs —
// e.g. `https://image.tmdb.org/t/p/w1280/<path>` — never proxy URLs. The
// approved architecture (#86) keeps UI and API same-origin in one container,
// so every `<img>` must be fetched through the `/api/v1/images` route and
// must never point at image.tmdb.org directly.
//
//   https://image.tmdb.org/t/p/w1280/abc.jpg
//     → /api/v1/images/tmdb/w1280/abc.jpg
//
// Empty, non-TMDB, or unparseable input → '' (the caller renders its
// fallback surface instead of a broken image).
const TMDB_HOST = 'image.tmdb.org'

export function toProxyUrl(url: string | null | undefined): string {
  if (!url) return ''
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return ''
  }
  if (u.hostname !== TMDB_HOST) return ''
  // TMDB serves artwork under /t/p/{size}/{path...}; keep that shape.
  const segments = u.pathname.split('/').filter(Boolean)
  if (segments.length < 3 || segments[0] !== 't' || segments[1] !== 'p') {
    return ''
  }
  return `/api/v1/images/tmdb/${segments.slice(2).join('/')}`
}
