import { useEffect, useState } from 'react'
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { client } from '../api/client'
import { toProxyUrl } from '../lib/image-proxy'

// The backdrop rotates on a slow cross-fade (issue #155): two stacked
// image layers, the active one fading in over ~2.5s while the index
// advances every BACKDROP_INTERVAL_MS.
const BACKDROP_INTERVAL_MS = 20_000

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  // Same-origin proxy URLs of the persisted library backdrops (issue #155).
  const [backdrops, setBackdrops] = useState<string[]>([])
  const [index, setIndex] = useState(0) // the backdrop the FRONT layer shows
  const [front, setFront] = useState(0) // 0 → layer A, 1 → layer B
  const [artFailed, setArtFailed] = useState(false)

  // Fetch the backdrop list once on mount (the route is public — no token).
  // Presentation-only: any failure (network, non-array) degrades to the
  // gradient fallback — never an error surface on the login page.
  useEffect(() => {
    let cancelled = false
    client
      .listBackdrops()
      .then((urls) => {
        if (cancelled) return
        setBackdrops(
          urls
            .map((u) => toProxyUrl(u))
            .filter((u): u is string => u !== ''),
        )
      })
      .catch(() => {
        // gradient fallback — nothing to do
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Rotate only when there is more than one backdrop.
  useEffect(() => {
    if (backdrops.length < 2) return
    const id = setInterval(() => {
      setIndex((i) => i + 1)
      setFront((f) => f ^ 1)
    }, BACKDROP_INTERVAL_MS)
    return () => clearInterval(id)
  }, [backdrops.length])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await login(username, password)
      // Successful sign-in: send the user to the route that originally
      // bounced them to /login (stored by AuthGate), or the dashboard.
      // AuthGate stores the FULL router location, so carry all of it
      // (pathname + search + hash): the top-bar global search deep-links
      // as /search/all?q=… and a pathname-only redirect would drop the
      // query (issue #123).
      const fromState = (location.state as {
        from?: { pathname: string; search?: string; hash?: string }
      } | null)?.from
      const from = fromState
        ? `${fromState.pathname}${fromState.search ?? ''}${fromState.hash ?? ''}`
        : null
      navigate(from && from !== '/login' ? from : '/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'login failed')
    } finally {
      setBusy(false)
    }
  }

  const n = backdrops.length
  // The front layer shows backdrops[index]; the back layer keeps the
  // previous backdrop (wrapping around) so the cross-fade has something
  // to fade from.
  const srcFor = (layer: 0 | 1) => {
    if (n === 0) return undefined
    const pos = (layer === front ? index : index - 1) % n
    return backdrops[(pos + n) % n]
  }

  const showArt = !artFailed && n > 0

  return (
    <div className="login-wrap">
      {/* Backdrop layer: gradient surface (always) + rotating artwork +
          heavy scrim. Decorative — the form carries the semantics. */}
      <div className="login-backdrop" aria-hidden="true">
        <div className="login-backdrop-surface" />
        {showArt && (
          <>
            <img
              className="login-backdrop-img"
              style={{ opacity: front === 0 ? 1 : 0 }}
              src={srcFor(0)}
              alt=""
              onError={() => setArtFailed(true)}
            />
            <img
              className="login-backdrop-img"
              style={{ opacity: front === 1 ? 1 : 0 }}
              src={srcFor(1)}
              alt=""
              onError={() => setArtFailed(true)}
            />
            <div className="login-backdrop-scrim" />
          </>
        )}
      </div>

      <div className="login-content">
        {/* Brand: the favicon mark + wordmark, centered above the card. */}
        <div className="login-brand">
          <img src="/favicon.svg" alt="" />
          <span>mediarr</span>
        </div>
        <form className="card login-card" onSubmit={submit} aria-label="login">
          <h1>
            mediarr <span className="dim">sign in</span>
          </h1>
          <label>
            Username
            <input
              data-testid="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
            />
          </label>
          <div className="login-field">
            <label>
              Password
              <input
                data-testid="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            <button
              type="button"
              className="login-password-toggle"
              data-testid="toggle-password"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? (
                <EyeSlashIcon width={18} aria-hidden="true" />
              ) : (
                <EyeIcon width={18} aria-hidden="true" />
              )}
            </button>
          </div>
          {error && (
            <p className="error" role="alert" data-testid="login-error">
              {error}
            </p>
          )}
          <button type="submit" className="login-submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
          <p className="dim small">
            First run: the username + password you enter become the initial admin account.
          </p>
        </form>
      </div>
    </div>
  )
}
