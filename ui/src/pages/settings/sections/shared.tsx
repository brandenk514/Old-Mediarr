import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, client } from '../../../api/client'
import type { SettingsSection } from '../../../api/types'

// shared.tsx holds the small building blocks every P5 settings section
// composes: the per-section document loader (defaults-merged read + error
// states), the busy/error submit wrapper, the error pill, and the section
// card frame. (#122: the frames are on the #115 token utilities — the same
// surface/border/radius/spacing the legacy .card/.dim/.error classes
// already resolved to, so the look is unchanged.)

// useSubmit is a busy/error wrapper around an async action (mirrors the
// add-flow useAddSubmit but does not re-throw — settings save errors are shown
// inline, not surfaced to a caller).
export function useSubmit() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = useCallback(
    async (run: () => Promise<void>) => {
      if (busy) return
      setBusy(true)
      setError('')
      try {
        await run()
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'save failed')
      } finally {
        setBusy(false)
      }
    },
    [busy],
  )

  return { busy, error, submit }
}

export function SaveError({ error, testId }: { error: string; testId: string }) {
  if (!error) return null
  return (
    <p className="text-error" role="alert" data-testid={testId}>
      {error}
    </p>
  )
}

// useSectionDoc loads one generic settings section document. The server merges
// stored values over the section defaults, so `doc` is complete as soon as it
// arrives (a fresh install reads default documents). Load failures surface as
// `error` (+ `authLost` on 401) rather than blanking the section.
export function useSectionDoc<T>(section: SettingsSection) {
  const [doc, setDoc] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [authLost, setAuthLost] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setAuthLost(false)
    client
      .getSettingsSection<T>(section)
      .then((d) => {
        if (!cancelled) setDoc(d)
      })
      .catch((e: unknown) => {
        if (cancelled) return
        if (e instanceof ApiError && e.status === 401) setAuthLost(true)
        setError(e instanceof Error ? e.message : 'failed to load settings')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [section, refreshKey])

  return { doc, loading, error, authLost, setDoc, refresh: () => setRefreshKey((k) => k + 1) }
}

// SectionError is the per-section error gate (the section's own load failed —
// the shell's nav still works, so a section failure never blanks the page).
export function SectionError({
  message,
  authLost,
  onRetry,
  testId,
}: {
  message: string
  authLost: boolean
  onRetry: () => void
  testId: string
}) {
  return (
    <div className="mb-4 rounded-[10px] border border-border bg-surface px-[1.2rem] py-4" data-testid={testId}>
      <h3 className="text-lg font-semibold">Section unavailable</h3>
      <p className="text-error" data-testid={`${testId}-message`}>
        {message}
      </p>
      {authLost && (
        <p>
          <Link to="/login">Sign in again</Link>
        </p>
      )}
      <button onClick={onRetry} data-testid={`${testId}-retry`}>
        Retry
      </button>
    </div>
  )
}

// SectionCard is the frame every section renders its content in.
export function SectionCard({
  title,
  hint,
  testId,
  children,
}: {
  title: string
  hint?: string
  testId?: string
  children: React.ReactNode
}) {
  return (
    <div className="mb-4 rounded-[10px] border border-border bg-surface px-[1.2rem] py-4" data-testid={testId}>
      <h3 className="text-lg font-semibold">{title}</h3>
      {hint && <p className="text-[0.8rem] text-text-muted">{hint}</p>}
      {children}
    </div>
  )
}

// FormRow is the two-column settings row (#154): the label (+ optional
// helper text) in the left column, the control in the right.
//
// Ported from Seerr's .form-row (src/styles/globals.css:265-284, MIT,
// © 2020 sct; the reference's 3-col grid with a col-span-2 input area).
// Token mapping: the label's text-sm font-bold text-gray-400 becomes
// text-sm font-semibold text-text-muted (the token scale's muted label
// weight); the reference's max-w-6xl row and max-w-xl control cap are
// kept. The column structure is the shared .form-grid class (index.css):
// 1fr 2fr on wide screens, and the ≤768px tier collapses it to a single
// column (label above the control) so every section inherits the mobile
// stacking from one rule (#158).
export function FormRow({
  label,
  htmlFor,
  hint,
  badge,
  labelTestId,
  children,
  wide = false,
}: {
  label: string
  /** The control's id (the label's htmlFor keeps label clicks working). */
  htmlFor?: string
  /** Helper text under the label (the reference's .label-tip slot). */
  hint?: string
  /** Optional Badge next to the label (e.g. an "Experimental" marker). */
  badge?: React.ReactNode
  /** data-testid for the label element (pre-existing label testids). */
  labelTestId?: string
  /** The control (input / select / checkbox / ...). */
  children: React.ReactNode
  /** Skip the max-w-xl control cap (full-width controls). */
  wide?: boolean
}) {
  return (
    <div className="form-grid mt-4 max-w-6xl gap-x-4 gap-y-1 sm:mt-5 sm:items-start sm:gap-4">
      <label
        htmlFor={htmlFor}
        data-testid={labelTestId}
        className="m-0 block pt-1.5 text-sm font-semibold leading-5 text-text-muted"
      >
        {label}
        {badge != null && (
          <span className="ml-2 inline-block align-middle" data-testid="form-row-badge">
            {badge}
          </span>
        )}
        {hint && (
          <span className="mt-0.5 block text-xs font-normal leading-4">{hint}</span>
        )}
      </label>
      <div className={`min-w-0 ${wide ? '' : 'max-w-xl'}`}>{children}</div>
    </div>
  )
}
