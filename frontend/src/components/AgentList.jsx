import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../services/api'
import ConfirmDialog from './ConfirmDialog'
import Icon from './Icon'

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value))
}

export default function AgentList({ limit, onDeleted }) {
  const [agents, setAgents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.get('/agents', { signal: controller.signal })
      .then((response) => setAgents(response.data))
      .catch((requestError) => {
        if (requestError.code !== 'ERR_CANCELED') setError('Agents could not be loaded. Check that the API is running.')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [])

  async function deleteAgent() {
    setDeleting(true)
    setError('')
    try {
      await api.delete(`/agents/${pendingDelete.id}`)
      setAgents((current) => current.filter((agent) => agent.id !== pendingDelete.id))
      setPendingDelete(null)
      onDeleted?.()
    } catch {
      setError('The agent could not be deleted. Try again.')
      setPendingDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  if (loading) return <div className="list-state" role="status">Loading agents…</div>
  const filteredAgents = agents.filter((agent) => `${agent.name} ${agent.description || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  const visibleAgents = limit ? filteredAgents.slice(0, limit) : filteredAgents

  return <>
    {error && <p className="form-alert" role="alert">{error}</p>}
    {!limit && agents.length > 0 && <div className="agent-list-toolbar"><label className="search-field"><Icon name="search" /><span className="visually-hidden">Search agents</span><input type="search" name="agent_search" autoComplete="off" placeholder="Search agents…" value={query} onChange={(event) => setQuery(event.target.value)} /></label><span>{filteredAgents.length} {filteredAgents.length === 1 ? 'agent' : 'agents'}</span></div>}
    {agents.length === 0 && !error ? (
      <section className="empty-panel compact-empty" aria-labelledby="agents-empty-heading">
        <span className="empty-icon"><Icon name="agent" size={28} /></span>
        <h2 id="agents-empty-heading">Create your first agent</h2>
        <p>Set a role and JSON output format, then try your first prompt.</p>
        <Link className="primary-button button-link" to="/agents/create">Create agent</Link>
      </section>
    ) : (
      <div className="agent-list">
        {visibleAgents.length > 0 && <div className="agent-list-heading" aria-hidden="true"><span>Agent</span><span>Configuration</span><span>Actions</span></div>}
        {visibleAgents.map((agent) => (
          <article className="agent-row" key={agent.id}>
            <div className="agent-identity"><span className="agent-avatar"><Icon name="agent" size={20} /></span><div><Link to={`/agents/${agent.id}`}>{agent.name}</Link><p>{agent.description || 'No description provided.'}</p></div></div>
            <dl className="agent-facts"><div><dt>Updated</dt><dd>{formatDate(agent.updated_at)}</dd></div><div><dt>Resources</dt><dd>{agent.resources.length}</dd></div><div><dt>Tools</dt><dd>{agent.tool_keys.length}</dd></div><div><dt>Status</dt><dd><span className="status-chip">Configured</span></dd></div></dl>
            <div className="agent-actions"><Link className="agent-run" to={`/agents/${agent.id}/execute`}><Icon name="send" size={14} />Run</Link><Link to={`/agents/${agent.id}/edit`}>Edit</Link><button type="button" onClick={() => setPendingDelete(agent)} aria-label={`Delete ${agent.name}`}>Delete</button></div>
          </article>
        ))}
        {agents.length > 0 && visibleAgents.length === 0 && <div className="list-state">No agents match “{query}”.</div>}
        {limit && agents.length > limit && <Link className="text-link all-agents-link" to="/agents">View all {agents.length} agents <span aria-hidden="true">↗</span></Link>}
      </div>
    )}
    {pendingDelete && <ConfirmDialog title={`Delete ${pendingDelete.name}?`} description="This removes the saved configuration, resources, API connections, and execution history." confirmLabel="Delete agent" cancelLabel="Keep agent" busy={deleting} onCancel={() => setPendingDelete(null)} onConfirm={deleteAgent} />}
  </>
}
