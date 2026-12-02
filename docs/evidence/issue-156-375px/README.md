# Issue #156 — v0.5.0 375px mobile capture pass

375px-class capture campaign for the v0.5.0 Seerr-style restyle (epic
#146): 8 surfaces × 375×812 (phones) = 8 PNGs.

Captured with Playwright against the served built UI on the
`deploy/compose.dev.yml` stack with explicit viewport emulation
(375×812), on branch `feat/issue-156-e2e-docs`, 2026-12-01. At 375px the
navigation surface is the #158 bottom tab bar (the five content kinds in
the row + a More panel with the remaining four sections), which is
visible in every in-app capture.

API responses for the library/discover/settings/system surfaces were
satisfied from the same deterministic fixtures as
`ui/e2e/issue-158-responsive.spec.ts` (wire shapes per
`ui/src/api/types.gen.ts`), so the captures are reproducible without a
seeded database. The keyless stack carries no upstream artwork, so the
detail hero renders its flat/scrim form and poster cards show their
initials stand-ins — the same condition the #158 capture campaign
documents.

| File | Surface | Viewport |
| --- | --- | --- |
| `login-375.png` | Login card, full-width inside the #155 backdrop | 375x812 |
| `discover-375.png` | Discover landing (#151): KPI strip 2-up + chevron-scroller rows | 375x812 |
| `grid-movies-375.png` | Movies poster grid, 2-up at the 480 tier (#150) | 375x812 |
| `list-tabbar-375.png` | Series list page with the fixed bottom tab bar (#158) | 375x812 |
| `movie-detail-375.png` | Movie detail (#152 hero surface, flat/scrim form on the keyless stack) | 375x812 |
| `activity-375.png` | Activity (#153): scrollable tab row, active tab in view | 375x812 |
| `settings-375.png` | Settings (#154): the 480-tier select fallback for the tab row | 375x812 |
| `system-375.png` | System (#154): the 480-tier select fallback for the tab row | 375x812 |
