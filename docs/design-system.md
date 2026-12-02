# Design system (issue #115, epic #114; v0.5.0 restyle: #147–#158)

Consistent, dark-first foundation for the unified UI. The token values are
the deterministic **Seerr source palette** (seerr reference fork
`brandenk514/seerr` @ `9399fe5a25df009340f7b2d74a5e66029d138eb8`, upstream
`seerr-team/seerr`, MIT (c) 2020 sct — a read-only design reference; the
ported values are data, not code, and every ported component carries its own
attribution): the near-black-navy Tailwind gray scale for surfaces/text/
lines, indigo for the accent, and the Seerr status hues. Token **names** and
utility mappings are unchanged across the restyle, so pages pick up new
values with zero edits. Sources (re-verified against the fork):
`src/styles/globals.css` (body `bg-gray-900`, `.sidebar` scrim gradient,
gray-700/600 lines and hover levels), `src/components/Discover/constants.ts`
(colorTones, genreColorMap), `src/components/Common/SettingsTabs` (the
TabRow reference), `src/components/MobileMenu` (the bottom tab bar
reference), `src/components/MovieDetails` / `TvDetails` (the detail hero
scrim), `tailwind.config.js` (Inter Variable).

## Stack: Tailwind v4

`ui/src/index.css` loads Tailwind v4 through `@tailwindcss/vite`
(`@import "tailwindcss"` + `@import './styles/tokens.css'`). The cascade
layer order is:

```
theme < base (preflight) < app < components < utilities
```

- `theme` — design tokens (`src/styles/tokens.css`, `@theme`).
- `base` — Tailwind preflight (CSS reset).
- `app` — the legacy hand-written app CSS. Sits **above** preflight, so
  legacy rules still win over the reset; a small preflight-compatibility
  block at its top restores the browser UA defaults (unstyled headings,
  paragraphs, lists, link underlines) the legacy CSS was written against.
- `utilities` — Tailwind utility classes. Sits **above** `app`, so the
  primitives' utility classes override the legacy global element rules
  (`button`, `input`, `label`, ...) — the behavior the unified shell needs.

## Tokens (`ui/src/styles/tokens.css`)

Single source of truth; every `@theme` token becomes a Tailwind utility.

### Color — surfaces (dark-first, Seerr near-black-navy family)

| Token                                     | Value                                                                                                   | Utility example        | Use                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------ |
| `--color-bg`                              | `#111827` (gray-900)                                                                                     | `bg-bg`                | page background (Seerr body)               |
| `--color-content`                         | `#1f2937` (gray-800)                                                                                     | `bg-content`           | content pane                               |
| `--color-surface`                         | `#1f2937` (gray-800)                                                                                     | `bg-surface`           | panels, cards (bordered, like the fork)    |
| `--color-surface-raised`                  | `#374151` (gray-700)                                                                                     | `bg-surface-raised`    | hover rows, popovers                       |
| `--color-rail` / `-hover` / `-active`     | `#1f2937` / `#374151` / `#4b5563` (gray-800/700/600)                                                     | `bg-rail`, `bg-rail-active` | sidebar (rail)                            |
| `--color-rail-scrim`                      | `linear-gradient(180deg, rgba(31, 41, 55, 1) 0%, #131928 100%)` (seerr `globals.css` `.sidebar`)        | `background: var(--color-rail-scrim)` | rail scrim (the #148 sidebar background)   |
| `--color-detail-hero-scrim`               | `linear-gradient(180deg, rgba(17, 24, 39, 0.47) 0%, var(--color-bg) 100%)` (seerr `MovieDetails`/`TvDetails` hero) | `background: var(--color-detail-hero-scrim)` | the #152 unified detail-view cinematic hero backdrop |

`--color-rail-scrim`, `--color-detail-hero-scrim`, and the `--tone-*` pairs
below are plain `:root` custom properties (outside `@theme`) so they always
ship verbatim.

### Color — semantic

| Token                | Value                   | Utility                  | Use                        |
| -------------------- | ----------------------- | ------------------------ | -------------------------- |
| `--color-text`       | `#e5e7eb` (gray-200)    | `text-text`              | primary text               |
| `--color-text-muted` | `#9ca3af` (gray-400)    | `text-text-muted`        | secondary text             |
| `--color-border`     | `#4b5563` (gray-600)    | `border-border`          | default border             |
| `--color-accent`     | `#4f46e5` (indigo-600)  | `bg-accent`              | actions, active, focus (primary) |
| `--color-accent-hover` | `#6366f1` (indigo-500) | `hover:bg-accent-hover`  | accent hover / bright      |
| `--color-success`    | `#22c55e` (green-500)   | `text-success`           | ok / complete / live       |
| `--color-warning`    | `#eab308` (yellow-500)  | `text-warning`           | queued / warning           |
| `--color-error`      | `#ef4444` (red-500)     | `text-error`             | failed / missing           |
| `--color-foot` / `-text` | `#f3f4f6` / `#374151` (gray-100/700) | `bg-foot` | poster-grid light footers |

### Duotone tones (Seerr port, issue #147)

The 14 `colorTones` and the `genreColorMap` are ported **verbatim** from
`seerr/src/components/Discover/constants.ts` @ 9399fe5a (MIT (c) 2020 sct).
In the fork they feed the TMDB `duotone` backdrop filter for Discover genre
cards; here they are exposed twice, so the v0.5.0 views consume them without
re-porting:

- **TS**: `ui/src/lib/tone-map.ts` — `colorTones`, `toneNames`,
  `genreColorMap`, `toneForGenre()` (black fallback, mirroring the fork's
  `genreColorMap[genre.id] ?? genreColorMap[0]` call sites).
- **CSS**: `--tone-<name>-dark` / `--tone-<name>-light` custom properties
  in `tokens.css` (a `:root` block, always emitted).

Each tone is a `[dark, light]` hex pair. The Badge duotone pill renders the
reference style: dark-hex background, light-hex text/border. Genre chips on
the movie/series detail pages map through `toneForGenre()` (the fork's
genre → tone lookup).

| Tone        | `--tone-*-dark` | `--tone-*-light` |
| ----------- | --------------- | ---------------- |
| `red`       | `#991B1B`       | `#FCA5A5`        |
| `darkred`   | `#1F2937`       | `#F87171`        |
| `blue`      | `#032541`       | `#01b4e4`        |
| `lightblue` | `#1F2937`       | `#60A5FA`        |
| `darkblue`  | `#1F2937`       | `#2864d2`        |
| `orange`    | `#92400E`       | `#FCD34D`        |
| `lightgreen`| `#065F46`       | `#6EE7B7`        |
| `green`     | `#087d29`       | `#21cb51`        |
| `purple`    | `#5B21B6`       | `#C4B5FD`        |
| `yellow`    | `#777e0d`       | `#e4ed55`        |
| `darkorange`| `#552c01`       | `#d47c1d`        |
| `black`     | `#1F2937`       | `#D1D5DB`        |
| `pink`      | `#9D174D`       | `#F9A8D4`        |
| `darkpurple`| `#480c8b`       | `#a96bef`        |

`genreColorMap` (TMDB genre id → tone; verbatim from the fork):

| id    | genre              | tone        |
| ----- | ------------------ | ----------- |
| 0     | (fallback)         | `black`     |
| 28    | Action             | `red`       |
| 12    | Adventure          | `darkpurple`|
| 16    | Animation          | `blue`      |
| 35    | Comedy             | `orange`    |
| 80    | Crime              | `darkblue`  |
| 99    | Documentary        | `lightgreen`|
| 18    | Drama              | `pink`      |
| 10751 | Family             | `yellow`    |
| 14    | Fantasy            | `lightblue` |
| 36    | History            | `orange`    |
| 27    | Horror             | `black`     |
| 10402 | Music              | `blue`      |
| 9648  | Mystery            | `purple`    |
| 10749 | Romance            | `pink`      |
| 878   | Science Fiction    | `lightblue` |
| 10770 | TV Movie           | `red`       |
| 53    | Thriller           | `black`     |
| 10752 | War                | `darkred`   |
| 37    | Western            | `orange`    |
| 10759 | Action & Adventure | `darkpurple`|
| 10762 | Kids               | `blue`      |
| 10763 | News               | `black`     |
| 10764 | Reality            | `darkorange`|
| 10765 | Sci-Fi & Fantasy   | `lightblue` |
| 10766 | Soap               | `pink`      |
| 10767 | Talk               | `lightgreen`|
| 10768 | War & Politics     | `darkred`   |

### Typography

Families: `--font-sans` (Inter leading the stack, system fallbacks),
`--font-mono`. The Seerr fork ships **Inter Variable**
(`tailwind.config.js`: `fontFamily.sans = ['Inter Variable', ...]`) — the
same family we lead with; the P1 stack/scale are kept and no font
dependency was added. Scale (size / line-height): `text-2xs` (11/14),
`text-xs` (12/16), `text-sm` (14/20), `text-base` (16/24), `text-lg`
(18/28), `text-xl` (20/28), `text-2xl` (24/32), `text-3xl` (30/36).
Weights (canonical usage): regular 400, medium 500 (nav, tables),
semibold 600 (headings, badges), bold 700 (brand, KPIs).

### Spacing

4px base grid (`--spacing: 0.25rem`); numeric utilities (`p-1` = 4px,
`gap-3` = 12px, ...). Canonical scale used by the primitives:
4 / 8 / 12 / 16 / 20 / 24 / 32 / 48 px.

Legacy aliases: the P1 `:root` variables (`--bg`, `--panel`, `--dim`,
`--ok`, ...) resolve to these tokens, so old pages keep working without
duplication. The `--topbar` / `--topbar-2` aliases and the
`--color-topbar` / `--color-topbar-hover` tokens were deleted outright in
#148, together with the legacy topbar layout's retirement.

## Shell (`src/pages/Layout.tsx`, `src/nav.ts`, `src/components/`)

The shell is the Seerr shape: a full-height **sidebar rail** beside a
content column whose **content header** carries the global search, and —
below 769px — a fixed **bottom tab bar** replacing the rail. Everything is
derived from `nav.ts` (`PATHS` + `SECTIONS` + `sectionForPath`), so the
rail, the tab bar, and the routes cannot drift (#116).

### Desktop (≥ 769px)

- **Sidebar rail** (`Sidebar`, #148): the brand block (wordmark, links to
  `/discover`), the nine sections — Discover, Movies, Series, Music, Books,
  Activity, Calendar, Settings, System — each a design-system `SidebarItem`
  (24px icon, label, active accent pill, trailing badge slot;
  `data-testid="rail-<id>"`), with per-section sub-links (add/import pages,
  the Activity queue/history/blocklist trio, the books unmapped/
  bookshelves/series trio, Indexers parked under Settings, the
  search/history/stats trio under the Indexers sub-group;
  `data-testid="rail-sub-<flattened-path>"`). The **version pill** footer
  chip is fed by the public `GET /version` endpoint (no new API, #148) and
  hides itself when the version is empty (an un-stamped dev build).
- **Content header** (`ContentHeader`, #148): the app's top row — it
  replaces the retired legacy topbar. Left: the **pill global search**
  (`data-testid="global-search-form"` / `global-search`) — cross-kind,
  Enter submits, navigates to the unified results route `/search/all?q=…`
  (#117); there is no dropdown. Right: the **notifications** bell (the
  `WS /api/v1/events` SSE-style live feed) and the **user menu**
  (avatar → profile link + logout).

### Mobile (≤ 768px)

The rail is swapped for the **bottom tab bar** (`components/bottom-tab-bar.tsx`,
#158 — the Seerr `MobileMenu` pattern translated into Mediarr's CSS/token
idiom, not the fork's Tailwind utilities):

- a fixed bottom bar (safe-area bottom padding, top border, the gray-800
  content surface at ~92% opacity; `data-testid="bottom-tab-bar"`) whose row
  holds the **five primary tabs** — the content kinds Discover, Movies,
  Series, Music, Books, in `SECTIONS` order — plus a **More** toggle
  (`data-testid="tabbar-more"`);
- the More toggle opens an expandable **panel above the row**
  (`data-testid="tabbar-panel"`) listing **all nine sections**
  (`tabbar-panel-item-<id>`); the panel is a dismissible dialog — close
  control, Escape, outside click, focus moves in on open and back to the
  toggle on close, body scroll locks — mirroring the retired #123
  NavDrawer's a11y care;
- tabs are derived from `SECTIONS` (`SECTIONS.slice(0, 5)`) with the active
  state from `sectionForPath`, so the bar can never drift from the rail;
  per-section badges are deliberately omitted (v1 choice, recorded in the
  #158 work order — the rail keeps them).

The content header persists on mobile. The 768px tier additionally makes
the tabbed surfaces' `TabRow` the horizontal scroll container (the
`Activity` tabs scroll instead of wrapping, #158). Capture evidence for the
responsive contract: `docs/evidence/issue-158-responsive/` (375/768, 16
PNGs) and `docs/evidence/issue-156-375px/` (the v0.5.0 375px pass).

## Primitives (`ui/src/components/primitives/`)

Import from the barrel: `import { Badge, Modal, ... } from
'./components/primitives'`.

| Component                          | Purpose                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------ |
| `PosterCard`                       | poster/cover art (or initials stand-in), title, meta, status badge, hover actions — the per-kind grids and the Discover rows |
| `Badge`, `BadgeGroup`              | kind / status / genre badges: 6 semantic tones (neutral, accent, info, success, warning, error) + the 14 Seerr duotone genre tones (#147: dark-hex bg, light-hex text/border); the legacy poster-ribbon tones map onto the semantic tones via `gridcontrols.toneFor` |
| `Modal`, `ConfirmDialog`           | detail overlays + confirm dialogs; portal, Escape/overlay close, focus management |
| `Dropdown`                         | filters, sort menus, option pickers; real menu semantics, disabled options |
| `SidebarItem`                      | nav row: icon, label, active state (`aria-current` + solid accent pill, #147), trailing badge slot — the rail's building block |
| `TabRow`                           | the horizontal tab row for the tabbed surfaces (Activity, Settings, System, the Indexers hub, the books sub-pages; #154) — active tab in the accent color, a thin divider under the row, and a **select fallback below the sm breakpoint** (the #154 mobile rule). Ported from Seerr's `SettingsTabs` |

Shell-level (not in the primitives barrel): `BottomTabBar`
(`components/bottom-tab-bar.tsx`, #158) and the `ContentHeader` / `Sidebar`
/ `VersionPill` pieces in `pages/Layout.tsx` (#148).

All primitives are UI-only (no data wiring — the shell/views wire
callbacks), use token utilities throughout, and carry unit tests
(`*.test.tsx` next to the components, vitest + Testing Library).

## Not done here (deliberate scope)

- No light theme (dark-first per #115) and no theming machinery — the
  tokens are the extension point, not a theme system.
- No per-genre *backdrop* duotone (the fork applies `colorTones` as a TMDB
  image filter on Discover genre cards); the tones are consumed here as
  Badge/genre-chip colors only.
- The legacy P1 components (`components/ui.tsx`, `components/poster.tsx`)
  are still used by a few remaining surfaces (the Indexers hub pages, parts
  of the list/detail shells); the primitives are the target and the restyle
  (#148–#154) has moved every first-class surface onto them.
- No API changes in the UI layer: the two v0.5.0 artwork routes
  (`GET /api/v1/images/...`, `GET /api/v1/backdrops`) are backend additions
  recorded in `docs/architecture.md` §4, consumed by the UI through
  `ui/src/lib/image-proxy.ts` (every `<img>` goes same-origin — never
  `image.tmdb.org` directly).
