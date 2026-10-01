import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ResourceSection from '../components/ResourceSection'
import ExternalApiSection from '../components/ExternalApiSection'
import api from '../services/api'
import { toAgentPayload, validateAgentDraft } from '../services/agentValidation'
import JsonViewer from '../components/JsonViewer'

const sections = [
  ['identity', 'Identity & instructions'], ['output', 'JSON output'],
  ['resources', 'Knowledge'], ['apis', 'API connections'], ['tools', 'Tools'], ['advanced', 'Advanced configuration'],
]
let nextRowId = 0

function newRow(kind) {
  return kind === 'input'
    ? { id: `row-${++nextRowId}`, name: '', type: 'string', description: '', required: true }
    : { id: `row-${++nextRowId}`, name: '', type: 'string', description: '' }
}

function initialDraft() {
  return {
    name: '', description: '', role: '', prompt_template: '{request}',
    input_schema: [{ ...newRow('input'), name: 'request', type: 'text', description: 'User request' }],
    output_schema: [{ ...newRow('output'), name: 'response', description: 'The answer to the user request' }], tool_keys: [],
  }
}

function draftFromAgent(agent) {
  return {
    name: agent.name,
    description: agent.description || '',
    role: agent.role,
    prompt_template: agent.prompt_template,
    input_schema: agent.input_schema.map((row) => ({ ...row, id: `row-${++nextRowId}` })),
    output_schema: agent.output_schema.map((row) => ({ ...row, description: row.description || '', id: `row-${++nextRowId}` })),
    tool_keys: agent.tool_keys || [],
  }
}

function FieldError({ id, message }) {
  return message ? <p className="field-error" id={id}>{message}</p> : null
}

function SchemaRow({ kind, row, index, error, onChange, onRemove }) {
  const input = kind === 'input'
  const prefix = `${kind}-${row.id}`
  const typeOptions = input
    ? ['string', 'number', 'boolean', 'text']
    : ['string', 'number', 'boolean', 'list', 'object']

  return (
    <fieldset className="schema-row">
      <legend>{input ? 'Input' : 'Output'} {index + 1}</legend>
      <div className="schema-row-grid">
        <div className="form-field">
          <label htmlFor={`${prefix}-name`}>Field name</label>
          <input
            id={`${prefix}-name`}
            name={`${kind}_field_name_${index}`}
            autoComplete="off"
            value={row.name}
            onChange={(event) => onChange('name', event.target.value)}
            placeholder={input ? 'product_name…' : 'strategy…'}
            maxLength={80}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${prefix}-error` : undefined}
          />
          <FieldError id={`${prefix}-error`} message={error} />
        </div>
        <div className="form-field">
          <label htmlFor={`${prefix}-type`}>Type</label>
          <select id={`${prefix}-type`} name={`${kind}_field_type_${index}`} autoComplete="off" value={row.type} onChange={(event) => onChange('type', event.target.value)}>
            {typeOptions.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
        </div>
        <div className="form-field schema-description">
          <label htmlFor={`${prefix}-description`}>Description <span className="optional">optional</span></label>
          <input
            id={`${prefix}-description`}
            name={`${kind}_field_description_${index}`}
            autoComplete="off"
            value={row.description}
            onChange={(event) => onChange('description', event.target.value)}
            placeholder={input ? 'What should the user provide?…' : 'What should the agent return?…'}
            maxLength={500}
          />
        </div>
        {input && (
          <label className="checkbox-field" htmlFor={`${prefix}-required`}>
            <input id={`${prefix}-required`} name={`${kind}_field_required_${index}`} type="checkbox" checked={row.required} onChange={(event) => onChange('required', event.target.checked)} />
            Required input
          </label>
        )}
      </div>
      <button className="remove-button" type="button" onClick={onRemove} aria-label={`Remove ${input ? 'input' : 'output'} ${index + 1}`}>Remove field</button>
    </fieldset>
  )
}

function apiResponseDetail(error) {
  const detail = error.response?.data?.detail
  if (Array.isArray(detail)) return detail.map((item) => item.msg).join(' ')
  if (typeof detail === 'string') return detail
  return ''
}

function apiErrorMessage(error) {
  return apiResponseDetail(error) || 'The agent could not be saved. Check that the API is running and try again.'
}

export default function AgentBuilder() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [draft, setDraft] = useState(initialDraft)
  const [attempted, setAttempted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [savedAgent, setSavedAgent] = useState(null)
  const [availableTools, setAvailableTools] = useState([])
  const [toolsError, setToolsError] = useState('')
  const [loadingAgent, setLoadingAgent] = useState(Boolean(id))
  const [loadError, setLoadError] = useState('')
  const [savedResources, setSavedResources] = useState([])
  const [pendingResources, setPendingResources] = useState([])
  const [resourceError, setResourceError] = useState('')
  const [removingResourceId, setRemovingResourceId] = useState(null)
  const [savedApis, setSavedApis] = useState([])
  const [pendingApis, setPendingApis] = useState([])
  const [apiError, setApiError] = useState('')
  const [removingApiId, setRemovingApiId] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const formRef = useRef(null)
  const validationSummaryRef = useRef(null)
  const errors = validateAgentDraft(draft)

  useEffect(() => {
    const controller = new AbortController()
    api.get('/tools', { signal: controller.signal })
      .then((response) => setAvailableTools(response.data))
      .catch((error) => {
        if (error.code !== 'ERR_CANCELED') setToolsError('The tool catalog is unavailable. Check that the API is running.')
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    setAttempted(false)
    setAdvancedOpen(false)
    setSavedAgent(null)
    setPendingResources([])
    setPendingApis([])
    setSaveError('')
    if (!id) {
      setDraft(initialDraft())
      setSavedResources([])
      setSavedApis([])
      setDirty(false)
      setLoadingAgent(false)
      return undefined
    }

    const controller = new AbortController()
    setLoadingAgent(true)
    setLoadError('')
    setSavedAgent(null)
    api.get(`/agents/${id}`, { signal: controller.signal })
      .then((response) => {
        setDraft(draftFromAgent(response.data))
        setSavedResources(response.data.resources || [])
        setSavedApis(response.data.external_apis || [])
        setDirty(false)
      })
      .catch((error) => {
        if (error.code !== 'ERR_CANCELED') {
          setLoadError(error.response?.status === 404
            ? 'This agent no longer exists.'
            : 'The agent could not be loaded. Check that the API is running and try again.')
        }
      })
      .finally(() => setLoadingAgent(false))
    return () => controller.abort()
  }, [id])

  useEffect(() => {
    function warnBeforeUnload(event) {
      if (!dirty || savedAgent) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnBeforeUnload)
    return () => window.removeEventListener('beforeunload', warnBeforeUnload)
  }, [dirty, savedAgent])

  function updateField(field, value) {
    setDraft((current) => ({ ...current, [field]: value }))
    setDirty(true)
    setSaveError('')
  }

  function updateRow(schema, rowId, field, value) {
    setDraft((current) => ({
      ...current,
      [schema]: current[schema].map((row) => row.id === rowId ? { ...row, [field]: value } : row),
    }))
    setSaveError('')
    setDirty(true)
  }

  function addRow(schema, kind) {
    setDraft((current) => ({ ...current, [schema]: [...current[schema], newRow(kind)] }))
    setDirty(true)
  }

  function removeRow(schema, rowId) {
    setDraft((current) => ({ ...current, [schema]: current[schema].filter((row) => row.id !== rowId) }))
    setDirty(true)
  }

  function toggleTool(toolKey) {
    setDraft((current) => ({
      ...current,
      tool_keys: current.tool_keys.includes(toolKey)
        ? current.tool_keys.filter((key) => key !== toolKey)
        : [...current.tool_keys, toolKey],
    }))
    setDirty(true)
  }

  function addResources(files) {
    const allowed = new Set(['txt', 'md', 'pdf'])
    const invalid = files.find((file) => !allowed.has(file.name.split('.').pop()?.toLowerCase()) || file.size > 5 * 1024 * 1024 || file.size === 0)
    if (invalid) {
      setResourceError(`${invalid.name} must be a non-empty TXT, Markdown, or PDF file no larger than 5 MB.`)
      return
    }
    setPendingResources((current) => [...current, ...files])
    setDirty(true)
    setResourceError('')
  }

  async function removeSavedResource(resource) {
    setRemovingResourceId(resource.id)
    setResourceError('')
    try {
      await api.delete(`/resources/${resource.id}`)
      setSavedResources((current) => current.filter((item) => item.id !== resource.id))
    } catch {
      setResourceError('The resource could not be removed. Try again.')
    } finally {
      setRemovingResourceId(null)
    }
  }

  async function uploadPendingResources(agentId) {
    let uploadedCount = 0
    for (const file of pendingResources) {
      const form = new FormData()
      form.append('agent_id', agentId)
      form.append('file', file)
      try {
        await api.post('/resources/upload', form, { timeout: 30000 })
        uploadedCount += 1
      } catch (error) {
        error.uploadedCount = uploadedCount
        throw error
      }
    }
  }

  async function removeSavedApi(connection) {
    setRemovingApiId(connection.id)
    setApiError('')
    try {
      await api.delete(`/agents/${id}/apis/${connection.id}`)
      setSavedApis((current) => current.filter((item) => item.id !== connection.id))
    } catch {
      setApiError('The API connection could not be removed. Try again.')
    } finally {
      setRemovingApiId(null)
    }
  }

  async function uploadPendingApis(agentId) {
    let uploadedCount = 0
    for (const connection of pendingApis) {
      try {
        await api.post(`/agents/${agentId}/apis`, connection)
        uploadedCount += 1
      } catch (error) {
        error.uploadedCount = uploadedCount
        throw error
      }
    }
  }

  async function persistAgent(simulateAfterSave) {
    setAttempted(true)
    setSaveError('')
    if (Object.keys(errors).length > 0) {
      if (Object.keys(errors).some((key) => key.startsWith('input_schema') || key === 'prompt_template')) setAdvancedOpen(true)
      requestAnimationFrame(() => {
        const invalid = formRef.current?.querySelector('[aria-invalid="true"]')
        if (invalid) invalid.focus()
        else validationSummaryRef.current?.focus()
      })
      return
    }

    setSaving(true)
    try {
      const payload = toAgentPayload(draft)
      const response = id
        ? await api.put(`/agents/${id}`, payload)
        : await api.post('/agents', payload)
      let persistedAgent = response.data
      if (pendingResources.length > 0) {
        try {
          await uploadPendingResources(response.data.id)
        } catch (error) {
          const detail = apiResponseDetail(error)
          if (id) {
            setPendingResources((current) => current.slice(error.uploadedCount || 0))
            const refreshed = await api.get(`/agents/${id}`).catch(() => null)
            if (refreshed) setSavedResources(refreshed.data.resources || [])
            setSaveError(`The agent changes were saved, but a resource upload failed${detail ? `: ${detail}` : '.'}`)
          } else {
            await api.delete(`/agents/${response.data.id}`).catch(() => null)
            setSaveError(`The agent was not kept because a resource upload failed${detail ? `: ${detail}` : '.'}`)
          }
          return
        }
      }
      if (pendingApis.length > 0) {
        try {
          await uploadPendingApis(response.data.id)
        } catch (error) {
          const detail = apiResponseDetail(error)
          if (id) {
            setPendingResources([])
            setPendingApis((current) => current.slice(error.uploadedCount || 0))
            const refreshed = await api.get(`/agents/${id}`).catch(() => null)
            if (refreshed) {
              setSavedResources(refreshed.data.resources || [])
              setSavedApis(refreshed.data.external_apis || [])
            }
            setSaveError(`The agent changes were saved, but an API connection failed${detail ? `: ${detail}` : '.'}`)
          } else {
            await api.delete(`/agents/${response.data.id}`).catch(() => null)
            setSaveError(`The agent was not kept because an API connection failed${detail ? `: ${detail}` : '.'}`)
          }
          return
        }
      }
      if (pendingResources.length > 0 || pendingApis.length > 0) {
        setPendingResources([])
        setPendingApis([])
        persistedAgent = (await api.get(`/agents/${response.data.id}`)).data
        setSavedResources(persistedAgent.resources || [])
        setSavedApis(persistedAgent.external_apis || [])
      }
      if (simulateAfterSave) {
        setDirty(false)
        navigate(`/agents/${persistedAgent.id}/execute`)
      } else {
        setDirty(false)
        setSavedAgent(persistedAgent)
      }
    } catch (error) {
      setSaveError(apiErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  function saveAgent(event) {
    event.preventDefault()
    persistAgent(false)
  }

  if (id && loadingAgent) {
    return (
      <div className="page">
        <header className="page-header"><p className="page-kicker">Agent builder</p><h1>Edit agent</h1><p className="page-description">Loading the saved configuration…</p></header>
      </div>
    )
  }

  if (id && loadError) {
    return (
      <div className="page">
        <header className="page-header"><p className="page-kicker">Agent builder</p><h1>Agent unavailable</h1><p className="page-description">{loadError}</p></header>
        <Link className="back-link" to="/agents">Back to agents</Link>
      </div>
    )
  }

  if (savedAgent) {
    return (
      <div className="page">
        <header className="page-header"><p className="page-kicker">Agent builder</p><h1>{id ? 'Agent updated' : 'Agent saved'}</h1><p className="page-description">{savedAgent.name} is stored as agent #{savedAgent.id}.</p></header>
        <section className="saved-panel" aria-label="Saved agent"><span aria-hidden="true">✓</span><div><h2>{savedAgent.name}</h2><p>Role, prompt, {savedAgent.input_schema.length} input {savedAgent.input_schema.length === 1 ? 'field' : 'fields'}, {savedAgent.resources.length} {savedAgent.resources.length === 1 ? 'resource' : 'resources'}, {savedAgent.external_apis.length} API {savedAgent.external_apis.length === 1 ? 'connection' : 'connections'}, and {savedAgent.tool_keys.length} selected {savedAgent.tool_keys.length === 1 ? 'tool' : 'tools'} saved.</p></div></section>
        <div className="action-buttons">
          <Link className="primary-button button-link" to={`/agents/${savedAgent.id}/execute`}>Simulate agent</Link>
          {id
            ? <Link className="secondary-button button-link" to={`/agents/${savedAgent.id}`}>Back to details</Link>
            : <button className="secondary-button" type="button" onClick={() => { setDraft(initialDraft()); setAttempted(false); setSavedAgent(null); setSavedResources([]); setPendingResources([]); setSavedApis([]); setPendingApis([]); setDirty(false) }}>Create another agent</button>}
        </div>
      </div>
    )
  }

  return (
    <div className="page builder-page">
      <header className="page-header">
        <h1>{id ? 'Edit agent' : 'Create an agent'}</h1>
        <p className="page-description">{id ? 'Refine the instructions, output contract, and capabilities.' : 'Give your agent a purpose, define its JSON response, and choose its capabilities.'}</p>
      </header>

      <div className="builder-layout">
        <aside className="builder-contents" aria-label="Builder sections">
          <p>Configuration</p>
          <nav aria-label="Builder sections">{sections.map(([anchor, label]) => <a href={`#${anchor}`} key={anchor} onClick={() => { if (anchor === 'advanced') setAdvancedOpen(true) }}>{label}</a>)}</nav>
          <div className="builder-preview"><strong>{draft.name || 'Untitled agent'}</strong><p>{dirty ? 'Unsaved changes' : id ? 'Saved configuration' : 'New configuration'}</p><JsonViewer preview value={Object.fromEntries(draft.output_schema.filter((row) => row.name.trim()).map((row) => [row.name, row.type === 'list' ? [] : row.type === 'object' ? {} : row.type === 'number' ? 0 : row.type === 'boolean' ? false : 'string']))} /></div>
        </aside>

        <form ref={formRef} className="builder-form" onSubmit={saveAgent} noValidate>
          <section className="builder-section" id="identity" aria-labelledby="identity-heading">
            <div className="section-heading"><div><h2 id="identity-heading">Identity & instructions</h2><p>Define the expertise and behavior that guide every response.</p></div></div>
            <div className="form-field">
              <label htmlFor="agent-name">Agent name <span className="required-mark">*</span></label>
              <input id="agent-name" name="agent_name" autoComplete="off" value={draft.name} onChange={(event) => updateField('name', event.target.value)} placeholder="MarketingAgent…" maxLength={120} aria-invalid={attempted && Boolean(errors.name)} aria-describedby={attempted && errors.name ? 'agent-name-error' : undefined} />
              {attempted && <FieldError id="agent-name-error" message={errors.name} />}
            </div>
            <div className="form-field">
              <label htmlFor="agent-description">Description <span className="optional">optional</span></label>
              <input id="agent-description" name="agent_description" autoComplete="off" value={draft.description} onChange={(event) => updateField('description', event.target.value)} placeholder="What does this agent help with?…" maxLength={1000} />
            </div>
            <div className="form-field">
              <label htmlFor="agent-role">Agent instructions <span className="required-mark">*</span></label>
              <textarea id="agent-role" name="agent_role" autoComplete="off" value={draft.role} onChange={(event) => updateField('role', event.target.value)} placeholder="You are a senior digital marketing expert specialized in social media campaigns…" rows={4} maxLength={8000} aria-invalid={attempted && Boolean(errors.role)} aria-describedby={attempted && errors.role ? 'agent-role-error' : 'role-help'} />
              <p className="field-help" id="role-help">Describe the expertise, tone, and rules the agent should follow.</p>
              {attempted && <FieldError id="agent-role-error" message={errors.role} />}
            </div>
          </section>


          <section className="builder-section" id="output" aria-labelledby="output-heading">
            <div className="section-heading"><div><h2 id="output-heading">JSON output</h2><p>Define the keys and types returned for every prompt.</p></div></div>
            {draft.output_schema.length === 0 && <p className="section-empty">No output fields yet. You can add them now or save without a defined output structure.</p>}
            {draft.output_schema.map((row, index) => <SchemaRow key={row.id} kind="output" row={row} index={index} error={attempted ? errors[`output_schema.${row.id}.name`] : undefined} onChange={(field, value) => updateRow('output_schema', row.id, field, value)} onRemove={() => removeRow('output_schema', row.id)} />)}
            {attempted && <FieldError id="output-schema-error" message={errors.output_schema} />}
            <button className="add-button" type="button" disabled={draft.output_schema.length >= 30} onClick={() => addRow('output_schema', 'output')}>+ Add output field</button>
          </section>

          <ResourceSection
            saved={savedResources}
            pending={pendingResources}
            error={resourceError}
            busyId={removingResourceId}
            onAdd={addResources}
            onRemoveSaved={removeSavedResource}
            onRemovePending={(index) => { setPendingResources((current) => current.filter((_, itemIndex) => itemIndex !== index)); setDirty(true) }}
          />
          <ExternalApiSection
            saved={savedApis}
            pending={pendingApis}
            error={apiError}
            busyId={removingApiId}
            onAdd={(connection) => { setPendingApis((current) => [...current, connection]); setApiError(''); setDirty(true) }}
            onRemoveSaved={removeSavedApi}
            onRemovePending={(index) => { setPendingApis((current) => current.filter((_, itemIndex) => itemIndex !== index)); setDirty(true) }}
          />
          <section className="builder-section" id="tools" aria-labelledby="tools-heading">
            <div className="section-heading"><div><h2 id="tools-heading">Tools</h2><p>Allow the agent to calculate, check dates, or analyze text.</p></div></div>
            {toolsError && <p className="form-alert" role="alert">{toolsError}</p>}
            {!toolsError && availableTools.length === 0 && <p className="section-empty">Loading the tool catalog…</p>}
            <div className="tool-selector">
              {availableTools.map((registeredTool) => {
                const selected = draft.tool_keys.includes(registeredTool.key)
                const properties = Object.keys(registeredTool.input_schema.properties || {})
                return (
                  <label className={`tool-option${selected ? ' tool-option--selected' : ''}`} key={registeredTool.key}>
                    <input name="tool_keys" type="checkbox" checked={selected} onChange={() => toggleTool(registeredTool.key)} />
                    <span className="tool-option-check" aria-hidden="true">{selected ? '✓' : ''}</span>
                    <span><strong>{registeredTool.name}</strong><small>{registeredTool.description}</small>{properties.length > 0 && <em>Inputs: {properties.join(', ')}</em>}</span>
                  </label>
                )
              })}
            </div>
          </section>

          <details id="advanced" className="advanced-config" open={advancedOpen} onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}>
          <summary><div><strong>Advanced configuration</strong><span>Input schema and prompt template for structured API requests</span></div><span className="advanced-chevron" aria-hidden="true">⌄</span></summary>
          <div className="advanced-body"><p className="field-help">The playground accepts a free-form prompt. These settings are used by API clients sending structured inputs.</p>
          <section className="builder-section" id="inputs" aria-labelledby="inputs-heading">
            <div className="section-heading"><span className="section-number">02</span><div><h2 id="inputs-heading">Inputs</h2><p>Choose the values someone must provide when running this agent.</p></div></div>
            {draft.input_schema.map((row, index) => <SchemaRow key={row.id} kind="input" row={row} index={index} error={attempted ? errors[`input_schema.${row.id}.name`] : undefined} onChange={(field, value) => updateRow('input_schema', row.id, field, value)} onRemove={() => removeRow('input_schema', row.id)} />)}
            {attempted && <FieldError id="input-schema-error" message={errors.input_schema} />}
            <button className="add-button" type="button" disabled={draft.input_schema.length >= 30} onClick={() => addRow('input_schema', 'input')}>+ Add input field</button>
          </section>

          <section className="builder-section" id="prompt" aria-labelledby="prompt-heading">
            <div className="section-heading"><span className="section-number">03</span><div><h2 id="prompt-heading">Prompt template</h2><p>Write the task and insert input names inside braces.</p></div></div>
            <div className="form-field">
              <label htmlFor="agent-prompt">Prompt template <span className="required-mark">*</span></label>
              <textarea id="agent-prompt" name="prompt_template" autoComplete="off" spellCheck={false} className="prompt-input" value={draft.prompt_template} onChange={(event) => updateField('prompt_template', event.target.value)} placeholder="Create a strategy for {product_name} with a budget of {budget}…" rows={6} maxLength={20000} aria-invalid={Boolean(errors.prompt_template) && (attempted || Boolean(draft.prompt_template.trim()))} aria-describedby={errors.prompt_template && (attempted || draft.prompt_template.trim()) ? 'prompt-error' : 'prompt-help'} />
              <p className="field-help" id="prompt-help">Available inputs: {draft.input_schema.map((row) => row.name.trim()).filter(Boolean).join(', ') || 'add an input field first'}. Use double braces for literal braces.</p>
              {(attempted || draft.prompt_template.trim()) && <FieldError id="prompt-error" message={errors.prompt_template} />}
            </div>
          </section>

          </div></details>

          <div className="builder-actions">
            {attempted && Object.keys(errors).length > 0 && <p ref={validationSummaryRef} className="form-alert" role="alert" tabIndex={-1}>Review the highlighted fields before saving.</p>}
            {saveError && <p className="form-alert" role="alert">{saveError}</p>}
            <div className="action-buttons"><button className="secondary-button" type="submit" disabled={saving}>{saving ? 'Saving…' : id ? 'Save changes' : 'Save agent'}</button><button className="primary-button" type="button" disabled={saving} onClick={() => persistAgent(true)}>{saving ? 'Saving…' : 'Save & open playground'}</button></div>
            <p>{dirty ? 'You have unsaved changes.' : 'Configure your agent, then send a prompt to test its JSON response.'}</p>
          </div>
        </form>
      </div>
    </div>
  )
}
