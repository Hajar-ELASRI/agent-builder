import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api from '../services/api'

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'short' }).format(new Date(value))
}

export default function AgentDetails() {
  const { id } = useParams()
  const [agent, setAgent] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.get(`/agents/${id}`, { signal: controller.signal })
      .then((response) => setAgent(response.data))
      .catch((requestError) => {
        if (requestError.code !== 'ERR_CANCELED') setError(requestError.response?.status === 404 ? 'This agent no longer exists.' : 'The agent could not be loaded.')
      })
      .finally(() => setLoading(false))
    return () => controller.abort()
  }, [id])

  if (loading) return <div className="page"><p className="page-kicker">Agent details</p><h1>Loading agent…</h1></div>
  if (!agent) return <div className="page"><p className="page-kicker">Agent details</p><h1>Agent unavailable</h1><p className="form-alert" role="alert">{error}</p><Link className="back-link" to="/agents">Back to agents</Link></div>

  return (
    <div className="page details-page">
      <header className="page-header page-header--with-action">
        <div>
        <p className="page-kicker">Agent details</p>
        <h1>{agent.name}</h1>
        <p className="page-description">{agent.description || 'No description provided.'}</p>
        </div>
        <div className="action-buttons"><Link className="primary-button button-link" to={`/agents/${id}/execute`}>Execute agent</Link><Link className="secondary-button button-link" to={`/agents/${id}/edit`}>Edit agent</Link></div>
      </header>
      <div className="details-grid">
        <section className="detail-panel detail-panel--wide"><h2>Role</h2><p>{agent.role}</p></section>
        <section className="detail-panel detail-panel--wide"><h2>Prompt template</h2><pre>{agent.prompt_template}</pre></section>
        <section className="detail-panel"><h2>Inputs</h2><ul className="schema-summary">{agent.input_schema.map((field) => <li key={field.name}><span><strong>{field.name}</strong><small>{field.description || 'No description'}</small></span><em>{field.type}{field.required ? ' · required' : ' · optional'}</em></li>)}</ul></section>
        <section className="detail-panel"><h2>Output</h2>{agent.output_schema.length > 0 ? <ul className="schema-summary">{agent.output_schema.map((field) => <li key={field.name}><span><strong>{field.name}</strong><small>{field.description || 'No description'}</small></span><em>{field.type}</em></li>)}</ul> : <p>No structured output configured.</p>}</section>
        <section className="detail-panel"><h2>Tools</h2>{agent.tool_keys.length > 0 ? <div className="tag-list">{agent.tool_keys.map((tool) => <code key={tool}>{tool}</code>)}</div> : <p>No tools selected.</p>}</section>
        <section className="detail-panel"><h2>Resources</h2>{agent.resources.length > 0 ? <ul className="schema-summary">{agent.resources.map((resource) => <li key={resource.id}><span><strong>{resource.filename}</strong><small>{resource.file_type.toUpperCase()}</small></span><em>{Math.max(1, Math.round(resource.size_bytes / 1024))} KB</em></li>)}</ul> : <p>No resources attached.</p>}</section>
        <section className="detail-panel"><h2>External APIs</h2>{agent.external_apis.length > 0 ? <ul className="schema-summary">{agent.external_apis.map((connection) => <li key={connection.id}><span><strong>{connection.name}</strong><small>{connection.base_url}{connection.endpoint}</small></span><em>{connection.method} · {connection.auth_type === 'none' ? 'no auth' : 'backend auth'}</em></li>)}</ul> : <p>No external APIs connected.</p>}</section>
      </div>
      <dl className="detail-dates"><div><dt>Created</dt><dd>{formatDate(agent.created_at)}</dd></div><div><dt>Last updated</dt><dd>{formatDate(agent.updated_at)}</dd></div></dl>
      <Link className="back-link" to="/agents">Back to agents</Link>
    </div>
  )
}
