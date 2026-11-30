import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'
import App from '../App'
import { LoginPage } from './Login'
import { client } from '../api/client'

vi.mock('../api/client', () => ({
  client: {
    login: vi.fn(),
    me: vi.fn(),
    logout: vi.fn(),
    // #155: the backdrop list defaults to the keyless/empty shape so the
    // existing auth tests are unaffected (gradient fallback rendered).
    listBackdrops: vi.fn().mockResolvedValue([]),
    listMovies: vi.fn(),
    getMovieStats: vi.fn().mockRejectedValue(new Error('stats unavailable')),
    getSystemHealth: vi.fn().mockResolvedValue({ checks: [], ok: 0, warning: 0, error: 0 }),
    // #123 redirect tests: the global search results route (fan-out).
    searchTv: vi.fn(),
    searchMovies: vi.fn(),
    searchArtists: vi.fn(),
    lookupBooks: vi.fn(),
  },
}))

function renderLogin() {
  // LoginPage uses useNavigate/useLocation (post-login redirect), so it must
  // mount inside a Router.
  render(
    <MemoryRouter>
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    </MemoryRouter>,
  )
}

// The backdrop imgs live in the aria-hidden backdrop layer; scope to them so
// the brand favicon (also an <img>) never collides.
function backdropImgs(): HTMLImageElement[] {
  return Array.from(document.querySelectorAll<HTMLImageElement>('.login-backdrop-img'))
}

describe('LoginPage', () => {
  it('renders the username and password fields', () => {
    renderLogin()
    expect(screen.getByTestId('username')).toBeInTheDocument()
    expect(screen.getByTestId('password')).toBeInTheDocument()
  })

  it('logs in with entered credentials', async () => {
    const user = userEvent.setup()
    vi.mocked(client.login).mockResolvedValue({
      token: 'ma_t',
      user: 'admin',
      role: 'admin',
      token_prefix: 'ma_',
    } as never)
    vi.mocked(client.me).mockResolvedValue({ username: 'admin', role: 'admin' })

    renderLogin()
    await user.type(screen.getByTestId('username'), 'admin')
    await user.type(screen.getByTestId('password'), 'a-very-long-password')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(client.login).toHaveBeenCalledWith({
      username: 'admin',
      password: 'a-very-long-password',
    })
  })

  it('shows a server error on failed login', async () => {
    const user = userEvent.setup()
    vi.mocked(client.login).mockRejectedValue(new Error('invalid credentials'))

    renderLogin()
    await user.type(screen.getByTestId('username'), 'admin')
    await user.type(screen.getByTestId('password'), 'wrong-password-here')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByTestId('login-error')).toHaveTextContent('invalid credentials')
  })

  // Regression: the API used to accept the password but the UI never
  // navigated away from /login, so users were stuck on the login screen.
  // Signing in must return the user to the route they originally requested.
  it('returns to the protected route the user requested after a successful login', async () => {
    const user = userEvent.setup()
    vi.mocked(client.login).mockResolvedValue({
      token: 'ma_t',
      user: 'admin',
      role: 'admin',
      token_prefix: 'ma_',
    } as never)
    vi.mocked(client.me).mockResolvedValue({ username: 'admin', role: 'admin' })
    vi.mocked(client.listMovies).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 25,
    } as never)

    render(
      <MemoryRouter initialEntries={['/movies']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    )

    // The auth gate bounced the visit to /login; sign in.
    await user.type(await screen.findByTestId('username'), 'admin')
    await user.type(screen.getByTestId('password'), 'a-very-long-password')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    // ...and the user lands back on the movies list, not the login page.
    expect(await screen.findByTestId('movies-title')).toBeInTheDocument()
    expect(screen.queryByTestId('username')).not.toBeInTheDocument()
  })

  // #123: the post-login redirect used to read ONLY from.pathname, so a
  // bounce from the top-bar global search (/search/all?q=…) landed on
  // /search/all with the query dropped. The stored location is the full
  // router location; the redirect must carry all of it.
  it('preserves the query string when returning to the global search route after login', async () => {
    const user = userEvent.setup()
    vi.mocked(client.login).mockResolvedValue({
      token: 'ma_t',
      user: 'admin',
      role: 'admin',
      token_prefix: 'ma_',
    } as never)
    vi.mocked(client.me).mockResolvedValue({ username: 'admin', role: 'admin' })
    vi.mocked(client.searchTv).mockResolvedValue([] as never)
    vi.mocked(client.searchMovies).mockResolvedValue([] as never)
    vi.mocked(client.searchArtists).mockResolvedValue({ artists: [] } as never)
    vi.mocked(client.lookupBooks).mockResolvedValue([] as never)

    render(
      <MemoryRouter initialEntries={['/search/all?q=dune']}>
        <AuthProvider>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    )

    // The auth gate bounced the visit to /login with the full location
    // (pathname + ?q=) in state; sign in.
    await user.type(await screen.findByTestId('username'), 'admin')
    await user.type(screen.getByTestId('password'), 'a-very-long-password')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    // The preserved query reaches the results page, not the idle state.
    const queryLine = await screen.findByTestId('global-search-query')
    expect(queryLine).toHaveTextContent('dune')
    expect(screen.queryByTestId('global-search-idle')).not.toBeInTheDocument()
  })

  it('preserves the hash when returning to a route after login', async () => {
    const user = userEvent.setup()
    vi.mocked(client.login).mockResolvedValue({
      token: 'ma_t',
      user: 'admin',
      role: 'admin',
      token_prefix: 'ma_',
    } as never)
    vi.mocked(client.me).mockResolvedValue({ username: 'admin', role: 'admin' })
    vi.mocked(client.listMovies).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 25,
    } as never)

    // Probe: observes the location the router settles on after login.
    let observed = ''
    function LocationProbe() {
      const location = useLocation()
      observed = `${location.pathname}${location.search}${location.hash}`
      return null
    }
    render(
      <MemoryRouter initialEntries={['/movies#top']}>
        <AuthProvider>
          <App />
          <LocationProbe />
        </AuthProvider>
      </MemoryRouter>,
    )

    await user.type(await screen.findByTestId('username'), 'admin')
    await user.type(screen.getByTestId('password'), 'a-very-long-password')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByTestId('movies-title')).toBeInTheDocument()
    expect(observed).toBe('/movies#top')
  })

  // ---- #155: the cinematic backdrop ----

  it('renders same-origin proxy URLs for the backdrops', async () => {
    vi.mocked(client.listBackdrops).mockResolvedValue([
      'https://image.tmdb.org/t/p/w1280/abc.jpg',
      'https://image.tmdb.org/t/p/w1280/def.jpg',
    ])

    renderLogin()

    // Two stacked cross-fade layers; every src is a SAME-ORIGIN proxy URL
    // (never image.tmdb.org directly — the #86 architecture).
    const imgs = await vi.waitFor(() => {
      const all = backdropImgs()
      if (all.length < 2) throw new Error('backdrop layers not rendered yet')
      return all
    })
    for (const img of imgs) {
      expect(img.getAttribute('src')).toMatch(/^\/api\/v1\/images\/tmdb\//)
      expect(img.getAttribute('src')).not.toContain('image.tmdb.org')
    }
    // The exact mapping for the first (front) backdrop.
    expect(imgs.some((i) => i.getAttribute('src') === '/api/v1/images/tmdb/w1280/abc.jpg')).toBe(
      true,
    )
    // The backdrop layer is decorative.
    expect(document.querySelector('.login-backdrop')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('keeps the gradient fallback when the backdrop list is empty', async () => {
    vi.mocked(client.listBackdrops).mockResolvedValue([])

    renderLogin()

    // Wait for the fetch to settle (the effect resolves before any paint).
    await vi.waitFor(() => expect(client.listBackdrops).toHaveBeenCalled())
    // No artwork layers, the themed gradient surface is there, no error.
    expect(document.querySelector('.login-backdrop-img')).toBeNull()
    expect(document.querySelector('.login-backdrop-surface')).not.toBeNull()
    expect(screen.queryByTestId('login-error')).not.toBeInTheDocument()
  })

  it('keeps the gradient fallback when the backdrop fetch rejects', async () => {
    vi.mocked(client.listBackdrops).mockRejectedValue(new Error('network down'))

    renderLogin()

    await vi.waitFor(() => expect(client.listBackdrops).toHaveBeenCalled())
    // A rejected fetch is presentation-only: no layers, no error node.
    expect(document.querySelector('.login-backdrop-img')).toBeNull()
    expect(document.querySelector('.login-backdrop-surface')).not.toBeNull()
    expect(screen.queryByTestId('login-error')).not.toBeInTheDocument()
  })

  it('falls back to the gradient when a backdrop image fails to load', async () => {
    vi.mocked(client.listBackdrops).mockResolvedValue(['https://image.tmdb.org/t/p/w1280/abc.jpg'])

    renderLogin()

    // Wait for the fetch to settle and the stacked layers to mount;
    // jsdom does not load images, so the error is fired by hand.
    const [img] = await vi.waitFor(() => {
      const all = backdropImgs()
      if (all.length < 2) throw new Error('backdrop layers not rendered yet')
      return all
    })
    fireEvent.error(img)
    expect(document.querySelector('.login-backdrop-img')).toBeNull()
    expect(document.querySelector('.login-backdrop-surface')).not.toBeNull()
  })

  it('toggles the password visibility with the eye button', async () => {
    const user = userEvent.setup()
    renderLogin()

    const password = screen.getByTestId('password')
    expect(password).toHaveAttribute('type', 'password')

    const toggle = screen.getByTestId('toggle-password')
    expect(toggle).toHaveAccessibleName('Show password')
    await user.click(toggle)
    expect(password).toHaveAttribute('type', 'text')
    expect(screen.getByTestId('toggle-password')).toHaveAccessibleName('Hide password')

    await user.click(screen.getByTestId('toggle-password'))
    expect(password).toHaveAttribute('type', 'password')
  })

  it('does not submit when the eye toggle is clicked', async () => {
    const user = userEvent.setup()
    vi.mocked(client.login).mockResolvedValue({
      token: 'ma_t',
      user: 'admin',
      role: 'admin',
      token_prefix: 'ma_',
    } as never)

    renderLogin()
    await user.click(screen.getByTestId('toggle-password'))
    expect(client.login).not.toHaveBeenCalled()
  })
})
