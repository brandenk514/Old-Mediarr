import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { client } from '../../../api/client'
import { GeneralSection } from './GeneralSection'
import { FormRow } from './shared'

// #158: the two-column form row is the shared .form-grid class — one app-CSS
// rule (1fr 2fr on wide, collapsing to a single column at the ≤768px tier)
// covers every section that composes a FormRow. These tests pin the class
// contract that the tier rule depends on.
vi.mock('../../../api/client', () => ({
  ApiError: class extends Error {
    status: number
    constructor(status: number) {
      super('boom')
      this.status = status
    }
  },
  client: {
    getSettingsSection: vi.fn(),
    putSettingsSection: vi.fn(),
  },
}))

describe('FormRow (#158 responsive contract)', () => {
  it('carries the shared .form-grid class, not the Tailwind column utilities', () => {
    render(
      <FormRow label="Host" htmlFor="host">
        <input id="host" data-testid="host-input" />
      </FormRow>,
    )
    const label = screen.getByText('Host')
    const row = label.parentElement
    expect(row).not.toBeNull()
    expect(row!.classList.contains('form-grid')).toBe(true)
    // The column structure comes from .form-grid (index.css) — a Tailwind
    // grid utility on the row would bypass the 768-tier collapse.
    for (const cls of ['grid', 'sm:grid-cols-3', 'md:grid-cols-3']) {
      expect(row!.classList.contains(cls), `row must not carry '${cls}'`).toBe(false)
    }
    // Structure: the label + the control wrapper, and the wrapper does not
    // span columns (the removed sm:col-span-2).
    const control = row!.children[1]
    expect(control.classList.contains('sm:col-span-2')).toBe(false)
    expect(control.querySelector('#host')).not.toBeNull()
  })
})

describe('GeneralSection (representative section, #158)', () => {
  it('renders its form rows with the shared .form-grid class', async () => {
    vi.mocked(client.getSettingsSection).mockResolvedValue({
      host: '0.0.0.0',
      port: 8080,
      base_url: '',
      ssl: false,
      auth_enabled: true,
      auth_pinning: true,
    } as never)
    render(
      <MemoryRouter>
        <GeneralSection />
      </MemoryRouter>,
    )
    // Once the document loads, the section's rows are .form-grid elements
    // carrying their controls (the shared class every section inherits).
    await waitFor(() => expect(document.querySelector('.form-grid')).not.toBeNull())
    const rows = document.querySelectorAll('.form-grid')
    expect(rows.length).toBeGreaterThanOrEqual(5)
    const hostRow = Array.from(rows).find((r) => r.querySelector('#gen-host'))
    expect(hostRow).toBeDefined()
    const label = hostRow!.querySelector('label')
    expect(label).not.toBeNull()
    expect(label!.textContent).toContain('Host')
    expect(label!.parentElement).toBe(hostRow)
  })
})
