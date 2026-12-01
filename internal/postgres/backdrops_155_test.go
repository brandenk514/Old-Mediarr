package postgres_test

import (
	"context"
	"database/sql"
	"testing"
	"time"

	movies "github.com/brandenk514/mediarr/internal/domains/movies"
	tv "github.com/brandenk514/mediarr/internal/domains/tv"
	"github.com/brandenk514/mediarr/internal/postgres"
	_ "github.com/jackc/pgx/v5/stdlib"
	tcpostgres "github.com/testcontainers/testcontainers-go/modules/postgres"
)

// startBackdropPG spins up a Postgres container, runs migrations, and
// returns BOTH library repositories over the same pool (issue #155: the
// login backdrops route reads one row family from each).
func startBackdropPG(t *testing.T) (*postgres.MovieRepo, *postgres.TVRepo) {
	t.Helper()
	ctx := context.Background()

	c, err := tcpostgres.Run(ctx,
		"postgres:16-alpine",
		tcpostgres.WithDatabase("mediarr"),
		tcpostgres.WithUsername("mediarr"),
		tcpostgres.WithPassword("mediarr-test"),
	)
	if err != nil {
		t.Fatalf("start postgres container: %v", err)
	}
	t.Cleanup(func() { _ = c.Terminate(context.Background()) })

	dsn, err := c.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		t.Fatalf("connection string: %v", err)
	}
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	deadline := time.Now().Add(30 * time.Second)
	for {
		if err := db.PingContext(ctx); err == nil {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("ping: %v", err)
		}
		time.Sleep(500 * time.Millisecond)
	}

	if err := postgres.NewWithDB(db).Migrate(ctx); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	return postgres.NewMovieRepo(db), postgres.NewTVRepo(db)
}

// TestBackdropURLs_PersistedRoundTrip is the #155 integration test: the
// login backdrops source against a REAL Postgres (testcontainers). It
// covers the keyless contract at the persistence tier:
//   - nothing persisted yet → both lists empty (never an error);
//   - persisted artwork (the enricher's Set*Artwork writes) reads back
//     in id order, with the keyless rows (empty backdrop) excluded;
//   - in-table duplicates stay (the API handler dedupes the union).
func TestBackdropURLs_PersistedRoundTrip(t *testing.T) {
	movieRepo, tvRepo := startBackdropPG(t)
	ctx := context.Background()

	// Keyless first: nothing enriched yet.
	if got, err := movieRepo.ListBackdropURLs(ctx); err != nil {
		t.Fatalf("ListBackdropURLs (movies, empty): %v", err)
	} else if len(got) != 0 {
		t.Fatalf("movies backdrops = %v, want []", got)
	}
	if got, err := tvRepo.ListBackdropURLs(ctx); err != nil {
		t.Fatalf("ListBackdropURLs (tv, empty): %v", err)
	} else if len(got) != 0 {
		t.Fatalf("tv backdrops = %v, want []", got)
	}

	// Movies: two enriched (sharing one backdrop), one keyless row.
	m1, err := movieRepo.CreateMovie(ctx, movies.Movie{
		Title: "Inception", Year: 2010, QualityProfile: "HD-1080p", Monitored: true,
	})
	if err != nil {
		t.Fatalf("create movie 1: %v", err)
	}
	m2, err := movieRepo.CreateMovie(ctx, movies.Movie{
		Title: "Dune Part Two", Year: 2024, QualityProfile: "HD-1080p", Monitored: true,
	})
	if err != nil {
		t.Fatalf("create movie 2: %v", err)
	}
	m3, err := movieRepo.CreateMovie(ctx, movies.Movie{
		Title: "Tenet", Year: 2020, QualityProfile: "HD-1080p", Monitored: true,
	})
	if err != nil {
		t.Fatalf("create movie 3: %v", err)
	}
	// The enricher's write (issue #149 Stage A); m3 stays keyless.
	if err := movieRepo.SetMovieArtwork(ctx, m1, "/m1-poster.jpg", "/m1-backdrop.jpg"); err != nil {
		t.Fatalf("SetMovieArtwork (m1): %v", err)
	}
	if err := movieRepo.SetMovieArtwork(ctx, m2, "/m2-poster.jpg", "/m1-backdrop.jpg"); err != nil {
		t.Fatalf("SetMovieArtwork (m2, shared URL): %v", err)
	}
	got, err := movieRepo.ListBackdropURLs(ctx)
	if err != nil {
		t.Fatalf("ListBackdropURLs (movies): %v", err)
	}
	// id order, non-empty only: the shared URL appears twice (the handler
	// dedupes), the keyless row (m3) does not appear at all.
	want := []string{"/m1-backdrop.jpg", "/m1-backdrop.jpg"}
	if len(got) != len(want) {
		t.Fatalf("movies backdrops = %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("movies backdrops = %v, want %v (first mismatch at %d)", got, want, i)
		}
	}
	_ = m3 // keyless by construction; its exclusion is asserted above

	// TV: one enriched series, one keyless row.
	s1, err := tvRepo.CreateSeries(ctx, tv.Series{
		Title: "The Wire", Year: 1999, QualityProfile: "HD-1080p", Monitored: true,
	})
	if err != nil {
		t.Fatalf("create series 1: %v", err)
	}
	if _, err := tvRepo.CreateSeries(ctx, tv.Series{
		Title: "Severance", Year: 2022, QualityProfile: "HD-1080p", Monitored: true,
	}); err != nil {
		t.Fatalf("create series 2: %v", err)
	}
	if err := tvRepo.SetSeriesArtwork(ctx, s1, "/s1-poster.jpg", "/s1-backdrop.jpg"); err != nil {
		t.Fatalf("SetSeriesArtwork (s1): %v", err)
	}
	got, err = tvRepo.ListBackdropURLs(ctx)
	if err != nil {
		t.Fatalf("ListBackdropURLs (tv): %v", err)
	}
	if len(got) != 1 || got[0] != "/s1-backdrop.jpg" {
		t.Fatalf("tv backdrops = %v, want [/s1-backdrop.jpg]", got)
	}
}
