import { useEffect, useState } from 'react'
import { client } from '../../../api/client'
import { Badge } from '../../../components/primitives'
import type { GeneralSettings } from '../../../api/types'
import { FormRow, SectionCard, SectionError, useSectionDoc, useSubmit } from './shared'

// Prowlarr PR4: the log verbosity levels the server accepts.
const LOG_LEVELS: GeneralSettings['log_level'][] = ['debug', 'info', 'warn', 'error']

// GeneralSection is the app-level section of the P5 settings shell: host /
// port / base URL / SSL and the auth toggles, plus the Prowlarr PR4 security
// + operations block (allowed hosts, certificate validation, outbound HTTP
// proxy, log level, analytics opt-out). It is reconciled with the
// env-based boot config — values apply at the next boot (the hints say so).
// (#154: the fields are two-column FormRow rows — label + helper text
// left, control right.)
export function GeneralSection() {
  const { doc, loading, error, authLost, refresh } = useSectionDoc<GeneralSettings>('general')

  const [host, setHost] = useState('')
  const [port, setPort] = useState('8080')
  const [baseUrl, setBaseUrl] = useState('')
  const [ssl, setSsl] = useState(false)
  const [authEnabled, setAuthEnabled] = useState(true)
  const [authPinning, setAuthPinning] = useState(true)
  // Prowlarr PR4 fields. The ?? defaults mirror the server's Document
  // fallbacks for documents that predate the fields (a stale saved doc
  // arrives with the keys absent — a missing key must seed the default,
  // or the shell's stale-fixture render would throw).
  const [allowedHosts, setAllowedHosts] = useState('')
  const [certValidation, setCertValidation] = useState(true)
  const [httpProxy, setHttpProxy] = useState('')
  const [logLevel, setLogLevel] = useState<GeneralSettings['log_level']>('info')
  const [analytics, setAnalytics] = useState(false)
  const [saved, setSaved] = useState(false)
  const { busy, submit } = useSubmit()

  useEffect(() => {
    if (!doc) return
    setHost(doc.host)
    setPort(String(doc.port))
    setBaseUrl(doc.base_url)
    setSsl(doc.ssl)
    setAuthEnabled(doc.auth_enabled)
    setAuthPinning(doc.auth_pinning)
    setAllowedHosts(doc.allowed_hosts ?? '')
    setCertValidation(doc.cert_validation ?? true)
    setHttpProxy(doc.http_proxy ?? '')
    setLogLevel(doc.log_level ?? 'info')
    setAnalytics(doc.analytics ?? false)
  }, [doc])

  if (error) {
    return <SectionError message={error} authLost={authLost} onRetry={refresh} testId="general-error" />
  }

  function handleSave() {
    void submit(async () => {
      const next: GeneralSettings = {
        host,
        port: Number(port) || 0,
        base_url: baseUrl,
        ssl,
        auth_enabled: authEnabled,
        auth_pinning: authPinning,
        allowed_hosts: allowedHosts,
        cert_validation: certValidation,
        http_proxy: httpProxy,
        log_level: logLevel,
        analytics,
      }
      await client.putSettingsSection<GeneralSettings>('general', next)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    })
  }

  return (
    <SectionCard
      title="General"
      hint="App-level settings. These are reconciled with the boot config and take effect on the next start."
      testId="general-card"
    >
      <FormRow label="Host" htmlFor="gen-host">
        <input id="gen-host" value={host} onChange={(e) => setHost(e.target.value)} data-testid="gen-host" />
      </FormRow>
      <FormRow label="Port" htmlFor="gen-port">
        <input
          id="gen-port"
          type="number"
          value={port}
          onChange={(e) => setPort(e.target.value)}
          data-testid="gen-port"
        />
      </FormRow>
      <FormRow label="Base URL" htmlFor="gen-base">
        <input id="gen-base" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} data-testid="gen-base" />
      </FormRow>
      <FormRow label="Use SSL" htmlFor="gen-ssl">
        <input
          id="gen-ssl"
          type="checkbox"
          className="h-5 w-5 p-0"
          checked={ssl}
          onChange={(e) => setSsl(e.target.checked)}
          data-testid="gen-ssl"
        />
      </FormRow>
      <FormRow label="Auth enabled" htmlFor="gen-auth">
        <input
          id="gen-auth"
          type="checkbox"
          className="h-5 w-5 p-0"
          checked={authEnabled}
          onChange={(e) => setAuthEnabled(e.target.checked)}
          data-testid="gen-auth"
        />
      </FormRow>
      <FormRow label="Auth pinning (require a token)" htmlFor="gen-pin">
        <input
          id="gen-pin"
          type="checkbox"
          className="h-5 w-5 p-0"
          checked={authPinning}
          onChange={(e) => setAuthPinning(e.target.checked)}
          data-testid="gen-pin"
        />
      </FormRow>

      {/* Prowlarr PR4: security + operations. The restart-hinted fields apply
          on the next start, like the rest of the boot-reconciled document. */}
      <h4>Security</h4>
      <FormRow
        label="Allowed hosts"
        htmlFor="gen-allowed-hosts"
        hint="Comma-separated hostnames the server may be reached on; empty = no restriction."
      >
        <input
          id="gen-allowed-hosts"
          value={allowedHosts}
          onChange={(e) => setAllowedHosts(e.target.value)}
          placeholder="media.local, 192.168.1.50"
          data-testid="gen-allowed-hosts"
        />
      </FormRow>
      <FormRow
        label="Validate TLS certificates on outbound connections"
        htmlFor="gen-cert-validation"
      >
        <input
          id="gen-cert-validation"
          type="checkbox"
          className="h-5 w-5 p-0"
          checked={certValidation}
          onChange={(e) => setCertValidation(e.target.checked)}
          data-testid="gen-cert-validation"
        />
      </FormRow>

      <h4>Network &amp; logging</h4>
      <FormRow label="Outbound HTTP proxy (requires restart)" htmlFor="gen-http-proxy">
        <input
          id="gen-http-proxy"
          value={httpProxy}
          onChange={(e) => setHttpProxy(e.target.value)}
          placeholder="http://proxy:3128"
          data-testid="gen-http-proxy"
        />
      </FormRow>
      <FormRow label="Log level (requires restart)" htmlFor="gen-log-level">
        <select
          id="gen-log-level"
          value={logLevel}
          onChange={(e) => setLogLevel(e.target.value as GeneralSettings['log_level'])}
          data-testid="gen-log-level"
        >
          {LOG_LEVELS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </FormRow>
      <FormRow
        label="Send anonymous usage analytics (opt-in; off by default)"
        htmlFor="gen-analytics"
      >
        <input
          id="gen-analytics"
          type="checkbox"
          className="h-5 w-5 p-0"
          checked={analytics}
          onChange={(e) => setAnalytics(e.target.checked)}
          data-testid="gen-analytics"
        />
      </FormRow>
      {saved && (
        <Badge tone="success" testId="general-saved">
          Saved
        </Badge>
      )}
      <button onClick={handleSave} disabled={busy || loading} data-testid="general-save">
        {busy ? 'Saving…' : 'Save general'}
      </button>
    </SectionCard>
  )
}
