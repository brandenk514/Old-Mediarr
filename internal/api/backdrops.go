package api

import (
	"context"
	"net/http"
)

// maxLoginBackdrops caps the login backdrop list (issue #155): the list is
// presentation-only, rotated client-side — a handful is all the login page
// ever renders, so the query stays small regardless of library size.
const maxLoginBackdrops = 10

// backdropLister is the minimal persistence surface the login backdrops
// route (#155) needs: the persisted, non-empty backdrop URLs of one
// library, oldest first. Both postgres repositories (*postgres.MovieRepo,
// *postgres.TVRepo) implement it; the api layer stays decoupled from the
// concrete types, so the handler tests can stub either source.
type backdropLister interface {
	ListBackdropURLs(ctx context.Context) ([]string, error)
}

// BackdropsDeps bundles what the login backdrops route needs (issue #155).
type BackdropsDeps struct {
	Movies backdropLister
	TV     backdropLister
}

// SetBackdrops wires the public pre-auth login backdrops route (issue #155).
// It is registered like /version and the image proxy (WITHOUT the bearer
// gate): the login page fetches it before it has any token. The response is
// upstream TMDB URLs; the UI rewrites them onto the same-origin
// /api/v1/images proxy (#149) before rendering.
func (s *Server) SetBackdrops(deps *BackdropsDeps) {
	s.backdropsDeps = deps
	s.register("GET /api/v1/backdrops", s.GetBackdrops)
}

// GetBackdrops handles GET /api/v1/backdrops (issue #155): the union of the
// persisted movie and TV backdrop URLs — movies first (by id), then TV
// (by id), deduped, capped at maxLoginBackdrops. It ALWAYS answers 200
// with a JSON array: an empty library or any DB error degrades to []
// (never 5xx — presentation-only data must not break the login page).
func (s *Server) GetBackdrops(w http.ResponseWriter, r *http.Request) {
	urls := []string{}
	if d := s.backdropsDeps; d != nil {
		if list, ok := gatherBackdrops(r.Context(), d.Movies, d.TV); ok {
			urls = list
		}
	}
	writeJSON(w, http.StatusOK, urls)
}

// gatherBackdrops folds the two libraries' persisted backdrop URLs into
// the deduped, capped login list (movies first, then TV). It reports
// ok=false on any source error — the route degrades to [] rather than
// surfacing the failure. Nil sources are skipped (unwired in tests).
func gatherBackdrops(ctx context.Context, sources ...backdropLister) ([]string, bool) {
	seen := make(map[string]struct{}, maxLoginBackdrops)
	out := []string{}
	for _, src := range sources {
		if src == nil {
			continue
		}
		list, err := src.ListBackdropURLs(ctx)
		if err != nil {
			return nil, false
		}
		for _, u := range list {
			if u == "" {
				continue
			}
			if _, dup := seen[u]; dup {
				continue
			}
			seen[u] = struct{}{}
			out = append(out, u)
			if len(out) == maxLoginBackdrops {
				return out, true
			}
		}
	}
	return out, true
}
