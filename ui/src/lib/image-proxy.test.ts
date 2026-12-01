import { describe, expect, it } from 'vitest'
import { toProxyUrl } from './image-proxy'

describe('toProxyUrl', () => {
  it('maps an upstream TMDB backdrop URL onto the same-origin proxy', () => {
    expect(toProxyUrl('https://image.tmdb.org/t/p/w1280/abc123.jpg')).toBe(
      '/api/v1/images/tmdb/w1280/abc123.jpg',
    )
  })

  it('maps any size segment and multi-segment paths', () => {
    expect(toProxyUrl('https://image.tmdb.org/t/p/original/xyz.jpg')).toBe(
      '/api/v1/images/tmdb/original/xyz.jpg',
    )
    expect(toProxyUrl('https://image.tmdb.org/t/p/w780/sub/dir/a.jpg')).toBe(
      '/api/v1/images/tmdb/w780/sub/dir/a.jpg',
    )
  })

  it('returns empty for empty or missing input', () => {
    expect(toProxyUrl('')).toBe('')
    expect(toProxyUrl(null)).toBe('')
    expect(toProxyUrl(undefined)).toBe('')
  })

  it('returns empty for non-TMDB hosts (never a cross-origin artwork URL)', () => {
    expect(toProxyUrl('http://example.com/t/p/w342/a.jpg')).toBe('')
    expect(toProxyUrl('https://www.image.tmdb.org/t/p/w342/a.jpg')).toBe('')
    expect(toProxyUrl('https://themoviedb.org/t/p/w342/a.jpg')).toBe('')
  })

  it('returns empty for unparseable or non-/t/p-shaped URLs', () => {
    expect(toProxyUrl('not a url')).toBe('')
    expect(toProxyUrl('https://image.tmdb.org/foo/bar.jpg')).toBe('')
    expect(toProxyUrl('https://image.tmdb.org/t/p.jpg')).toBe('')
  })
})
