// issue #158 (AC3): the poster-grid A–Z jump bar is hidden at the 480 tier.
//
// The #150 list grids (movies/tv/music/books) render the primitive PosterCard
// without an A–Z bar; the AzJump bar itself lives in the legacy
// PosterGrid/MusicGrid components, and the indexers keep their own .idx-az
// variant. The 480 tier must hide every NON-indexer .az-jump (a fixed
// right-edge overlay that would cover the grid on small phones) while
// leaving .idx-az to its own rules. This test pins that tier rule in
// src/index.css so it cannot regress silently.
//
// Lived outside src/ on purpose: the app tsconfig (tsconfig.app.json) scopes
// `types` to vite/client (no node types), and vitest stubs `?raw` CSS
// imports — so the stylesheet is read with node:fs instead.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const css = readFileSync(join(here, '../../src/index.css'), 'utf8')

/** The bodies of every `@media (max-width: 480px) { ... }` block (brace-matched). */
function media480Bodies(): string {
  const out: string[] = []
  const marker = '@media (max-width: 480px)'
  let i = 0
  while ((i = css.indexOf(marker, i)) !== -1) {
    const open = css.indexOf('{', i + marker.length)
    let depth = 1
    let j = open + 1
    while (j < css.length && depth > 0) {
      if (css[j] === '{') depth++
      else if (css[j] === '}') depth--
      j++
    }
    out.push(css.slice(open + 1, j - 1))
    i = j
  }
  return out.join('\n')
}

describe('index.css — issue #158 responsive tiers', () => {
  it('hides the non-indexer A–Z jump bar at the 480 tier (kept for the indexers)', () => {
    const body = media480Bodies()
    expect(body).toMatch(/\.az-jump:not\(\.idx-az\)\s*\{\s*display:\s*none;?\s*\}/)
  })

  it('extends the existing tiers only (no 375px-specific media query)', () => {
    expect(css).not.toMatch(/@media[^{]*375px/)
  })
})
