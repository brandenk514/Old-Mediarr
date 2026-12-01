# Issue #158 — responsive capture evidence

375/768 capture campaign for the responsive follow-through (issue #158): 8
surfaces x {375x812 (phone), 768x1024 (tablet)} = 16 PNGs.

Captured with Playwright against the seeded `deploy/compose.dev.yml` stack
(real login, seeded movies/series) with explicit viewport emulation, on
branch `feat/issue-158-responsive` at the pre-push state (f961fc5),
2026-11-30.

| File | Surface | Viewport |
| --- | --- | --- |
| `login-375.png` | Login card, full-width inside the #155 backdrop | 375x812 |
| `list-tabbar-375.png` | Series list page with the fixed bottom tab bar | 375x812 |
| `movie-detail-375.png` | Movie detail: stacked hero, metadata card below content | 375x812 |
| `grid-movies-375.png` | Movies poster grid, 2-up at the 480 tier | 375x812 |
| `discover-375.png` | Discover: KPI strip 2-up + chevron-scroller rows | 375x812 |
| `activity-375.png` | Activity: scrollable tab row, active tab in view | 375x812 |
| `settings-375.png` | Settings: #154 select fallback, stacked label/control rows | 375x812 |
| `system-375.png` | System status (health/disk/About), stacked form | 375x812 |
| `login-768.png` | Login card at the tablet tier | 768x1024 |
| `list-tabbar-768.png` | Series list page with the bottom tab bar | 768x1024 |
| `movie-detail-768.png` | Movie detail at 768: metadata card below content column | 768x1024 |
| `grid-movies-768.png` | Movies poster grid, 3-up at the 768 tier | 768x1024 |
| `discover-768.png` | Discover at 768: KPI strip row + scroller rows | 768x1024 |
| `activity-768.png` | Activity at 768: scrollable tab row | 768x1024 |
| `settings-768.png` | Settings at 768: tab row + stacked form rows | 768x1024 |
| `system-768.png` | System at 768: tab row + stacked About grid | 768x1024 |
