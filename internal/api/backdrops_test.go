package api

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/brandenk514/mediarr/internal/health"
)

// fakeBackdropLister implements backdropLister for the handler tests: a
// canned URL list (and optional error) per source.
type fakeBackdropLister struct {
	urls []string
	err  error
}

func (f *fakeBackdropLister) ListBackdropURLs(ctx context.Context) ([]string, error) {
	return f.urls, f.err
}

// newBackdropsTestServer builds a Server with the backdrops route wired to
// the two stub sources.
func newBackdropsTestServer(t *testing.T, movies, tv *fakeBackdropLister) *Server {
	t.Helper()
	s := NewServer(health.NewChecker(nil, nil))
	s.SetBackdrops(&BackdropsDeps{Movies: movies, TV: tv})
	return s
}

// getBackdrops issues the pre-auth request and returns the decoded body.
// It fails the test on any non-200 status: the route must ALWAYS answer 200.
func getBackdrops(t *testing.T, s *Server) []string {
	t.Helper()
	w := httptest.NewRecorder()
	s.Handler().ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/v1/backdrops", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", w.Code)
	}
	var urls []string
	if err := json.Unmarshal(w.Body.Bytes(), &urls); err != nil {
		t.Fatalf("body %q is not a JSON array: %v", w.Body.String(), err)
	}
	return urls
}

func TestBackdrops_EmptyLibrary(t *testing.T) {
	// Empty sources: 200 with a JSON [] (never null).
	s := newBackdropsTestServer(t, &fakeBackdropLister{}, &fakeBackdropLister{})
	urls := getBackdrops(t, s)
	if urls == nil {
		t.Fatal("body must be a JSON array, not null")
	}
	if len(urls) != 0 {
		t.Fatalf("urls = %v, want []", urls)
	}
}

func TestBackdrops_UnwiredDepsDegradeToEmpty(t *testing.T) {
	// The route registered without SetBackdrops ever being called: the
	// handler still answers 200 [] (never 5xx).
	s := NewServer(health.NewChecker(nil, nil))
	s.register("GET /api/v1/backdrops", s.GetBackdrops)
	urls := getBackdrops(t, s)
	if urls == nil || len(urls) != 0 {
		t.Fatalf("urls = %#v, want []", urls)
	}
}

func TestBackdrops_SourceErrorDegradesToEmpty(t *testing.T) {
	// Any DB error → 200 [] (never a 5xx): presentation-only data must
	// not break the login page.
	cases := []struct {
		name   string
		movies *fakeBackdropLister
		tv     *fakeBackdropLister
	}{
		{
			name:   "movies",
			movies: &fakeBackdropLister{err: errors.New("db down")},
			tv:     &fakeBackdropLister{urls: []string{"/tv.jpg"}},
		},
		{
			name:   "tv",
			movies: &fakeBackdropLister{urls: []string{"/movie.jpg"}},
			tv:     &fakeBackdropLister{err: errors.New("db down")},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			urls := getBackdrops(t, newBackdropsTestServer(t, tc.movies, tc.tv))
			if urls == nil || len(urls) != 0 {
				t.Fatalf("urls = %#v, want []", urls)
			}
		})
	}
}

func TestBackdrops_PopulatedDedupedCapped(t *testing.T) {
	// Movies first (by id), then TV (by id); duplicates collapse to the
	// first occurrence (the movie's when both libraries share a URL).
	s := newBackdropsTestServer(t,
		&fakeBackdropLister{urls: []string{"/m1.jpg", "/shared.jpg", "/shared.jpg", "/m3.jpg"}},
		&fakeBackdropLister{urls: []string{"/shared.jpg", "/t2.jpg"}},
	)
	urls := getBackdrops(t, s)
	want := []string{"/m1.jpg", "/shared.jpg", "/m3.jpg", "/t2.jpg"}
	if len(urls) != len(want) {
		t.Fatalf("urls = %v, want %v", urls, want)
	}
	for i := range want {
		if urls[i] != want[i] {
			t.Fatalf("urls = %v, want %v (first mismatch at %d)", urls, want, i)
		}
	}
}

func TestBackdrops_CappedAtTen(t *testing.T) {
	var movieURLs, tvURLs []string
	for i := 0; i < 8; i++ {
		movieURLs = append(movieURLs, "/m"+string(rune('a'+i))+".jpg")
	}
	for i := 0; i < 5; i++ {
		tvURLs = append(tvURLs, "/t"+string(rune('a'+i))+".jpg")
	}
	// 13 URLs with one cross-library duplicate: the list stops at the cap
	// of 10, and a shared URL is kept at the movie's position (dedupe
	// before cap).
	tvURLs = append(tvURLs, movieURLs[0])
	s := newBackdropsTestServer(t,
		&fakeBackdropLister{urls: movieURLs},
		&fakeBackdropLister{urls: tvURLs},
	)
	urls := getBackdrops(t, s)
	if len(urls) != maxLoginBackdrops {
		t.Fatalf("len(urls) = %d, want %d: %v", len(urls), maxLoginBackdrops, urls)
	}
	// All 8 movies must be present (the cap cuts only into the TV tail).
	for _, u := range movieURLs {
		found := false
		for _, g := range urls {
			if g == u {
				found = true
				break
			}
		}
		if !found {
			t.Fatalf("movie URL %q missing from capped list %v", u, urls)
		}
	}
}
