import { useRef, useState } from 'react'
import ConfirmDialog from './ConfirmDialog'

const emptyConnection = {
  name: '', description: '', base_url: '', endpoint: '/', method: 'GET',
  headers: '{}', query_params: '{}', auth_type: 'none', secret_env_var: '', auth_header: 'X-API-Key',
}

function parseObject(value, label) {
  let parsed
  try {
    parsed = JSON.parse(value || '{}')
  } catch {
    throw new Error(`${label} must be valid JSON.`)
  }
  if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object' || Object.values(parsed).some((item) => typeof item !== 'string')) {
    throw new Error(`${label} must be a JSON object with string values.`)
  }
  return parsed
}

function ConnectionRow({ connection, pending, busy, onRemove }) {
  return (
    <li className="api-row">
      <span className={`method-chip method-chip--${connection.method.toLowerCase()}`}>{connection.method}</span>
      <span className="api-identity"><strong>{connection.name}</strong><code>{connection.base_url}{connection.endpoint}</code></span>
      <span className="api-auth">{connection.auth_type === 'none' ? 'No auth' : `${connection.auth_type === 'bearer' ? 'Bearer' : 'API key'} · backend env`}{pending ? ' · saves with agent' : ''}</span>
      <button type="button" onClick={onRemove} disabled={busy}>{busy ? 'Removing…' : 'Remove'}</button>
    </li>
  )
}

export default function ExternalApiSection({ saved = [], pending = [], error, busyId, onAdd, onRemoveSaved, onRemovePending }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(emptyConnection)
  const [formError, setFormError] = useState('')
  const [pendingRemoval, setPendingRemoval] = useState(null)
  const errorRef = useRef(null)

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
    setFormError('')
  }

  function addConnection() {
    try {
      const url = new URL(form.base_url)
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Enter an absolute HTTP or HTTPS base URL without credentials or query parameters.')
      if (!form.name.trim()) throw new Error('Enter an API name.')
      if (!form.endpoint.startsWith('/') || form.endpoint.includes('?') || form.endpoint.includes('#')) throw new Error('Endpoint must start with /. Add query parameters separately.')
      if (form.auth_type !== 'none' && !/^[A-Z_][A-Z0-9_]*$/.test(form.secret_env_var)) throw new Error('Use an uppercase backend environment variable name for authentication.')
      if (form.auth_type === 'api_key' && !form.auth_header.trim()) throw new Error('Enter the header that receives the API key.')

      onAdd({
        name: form.name.trim(),
        description: form.description.trim(),
        base_url: form.base_url.trim().replace(/\/$/, ''),
        endpoint: form.endpoint.trim(),
        method: form.method,
        headers: parseObject(form.headers, 'Headers'),
        query_params: parseObject(form.query_params, 'Query parameters'),
        auth_type: form.auth_type,
        secret_env_var: form.auth_type === 'none' ? null : form.secret_env_var.trim(),
        auth_header: form.auth_type === 'api_key' ? form.auth_header.trim() : form.auth_type === 'bearer' ? 'Authorization' : null,
      })
      setForm(emptyConnection)
      setOpen(false)
    } catch (validationError) {
      setFormError(validationError.message)
      requestAnimationFrame(() => errorRef.current?.focus())
    }
  }

  async function confirmRemoval() {
    await onRemoveSaved(pendingRemoval)
    setPendingRemoval(null)
  }

  return (
    <section className="builder-section" id="apis" aria-labelledby="apis-heading">
      <div className="section-heading"><div><h2 id="apis-heading">API connections</h2><p>Connect a service the agent can call to complete its task.</p></div></div>
      {!open && <button className="add-button" type="button" onClick={() => setOpen(true)}>+ Add API connection</button>}
      {open && (
        <div className="api-editor" onKeyDown={(event) => { if (event.key === 'Enter' && event.target.tagName === 'INPUT') { event.preventDefault(); addConnection() } }}>
          <div className="api-editor-heading"><strong>New connection</strong><button type="button" onClick={() => { setOpen(false); setFormError('') }}>Cancel</button></div>
          <div className="api-form-grid">
            <div className="form-field"><label htmlFor="api-name">API name</label><input id="api-name" name="api_name" autoComplete="off" maxLength={120} value={form.name} onChange={(event) => update('name', event.target.value)} placeholder="Weather service…" /></div>
            <div className="form-field"><label htmlFor="api-method">HTTP method</label><select id="api-method" name="api_method" autoComplete="off" value={form.method} onChange={(event) => update('method', event.target.value)}><option>GET</option><option>POST</option></select></div>
            <div className="form-field api-wide"><label htmlFor="api-description">Description</label><input id="api-description" name="api_description" autoComplete="off" maxLength={1000} value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="When should the agent call this API?…" /></div>
            <div className="form-field"><label htmlFor="api-base-url">Base URL</label><input id="api-base-url" name="api_base_url" type="url" autoComplete="off" spellCheck={false} maxLength={500} className="code-input" value={form.base_url} onChange={(event) => update('base_url', event.target.value)} placeholder="https://api.example.com…" /></div>
            <div className="form-field"><label htmlFor="api-endpoint">Endpoint</label><input id="api-endpoint" name="api_endpoint" autoComplete="off" spellCheck={false} maxLength={500} className="code-input" value={form.endpoint} onChange={(event) => update('endpoint', event.target.value)} placeholder="/v1/search…" /></div>
            <div className="form-field"><label htmlFor="api-query">Default query parameters</label><textarea id="api-query" name="api_query_params" autoComplete="off" spellCheck={false} className="code-input" rows="3" value={form.query_params} onChange={(event) => update('query_params', event.target.value)} /></div>
            <div className="form-field"><label htmlFor="api-headers">Public headers</label><textarea id="api-headers" name="api_headers" autoComplete="off" spellCheck={false} className="code-input" rows="3" value={form.headers} onChange={(event) => update('headers', event.target.value)} /></div>
            <div className="form-field"><label htmlFor="api-auth">Authentication</label><select id="api-auth" name="api_auth_type" autoComplete="off" value={form.auth_type} onChange={(event) => update('auth_type', event.target.value)}><option value="none">None</option><option value="bearer">Bearer token</option><option value="api_key">API key header</option></select></div>
            {form.auth_type !== 'none' && <div className="form-field"><label htmlFor="api-env">Backend environment variable</label><input id="api-env" name="api_secret_env_var" autoComplete="off" spellCheck={false} className="code-input" value={form.secret_env_var} onChange={(event) => update('secret_env_var', event.target.value.toUpperCase())} placeholder="WEATHER_API_KEY…" /></div>}
            {form.auth_type === 'api_key' && <div className="form-field"><label htmlFor="api-auth-header">Authentication header</label><input id="api-auth-header" name="api_auth_header" autoComplete="off" spellCheck={false} className="code-input" value={form.auth_header} onChange={(event) => update('auth_header', event.target.value)} placeholder="X-API-Key…" /></div>}
          </div>
          <p className="api-secret-note">Enter only the variable name here. Put its secret value in <code>backend/.env</code>.</p>
          {formError && <p ref={errorRef} className="field-error" role="alert" tabIndex={-1}>{formError}</p>}
          <button className="secondary-button" type="button" onClick={addConnection}>Add connection</button>
        </div>
      )}
      {error && <p className="form-alert resource-alert" role="alert">{error}</p>}
      {(saved.length > 0 || pending.length > 0) && <ul className="api-list">
        {saved.map((connection) => <ConnectionRow key={`api-${connection.id}`} connection={connection} busy={busyId === connection.id} onRemove={() => setPendingRemoval(connection)} />)}
        {pending.map((connection, index) => <ConnectionRow key={`pending-api-${index}-${connection.name}`} connection={connection} pending onRemove={() => onRemovePending(index)} />)}
      </ul>}
      {pendingRemoval && <ConfirmDialog title={`Remove ${pendingRemoval.name}?`} description="The agent will no longer be able to call this external API." confirmLabel="Remove connection" cancelLabel="Keep connection" busy={busyId === pendingRemoval.id} onCancel={() => setPendingRemoval(null)} onConfirm={confirmRemoval} />}
    </section>
  )
}
