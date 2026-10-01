import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatBytes } from '../components/ResourceSection'
import api from '../services/api'
import ConfirmDialog from '../components/ConfirmDialog'

export default function Resources() {
  const [resources, setResources] = useState([])
  const [agentNames, setAgentNames] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [removingId, setRemovingId] = useState(null)
  const [pendingRemoval, setPendingRemoval] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      api.get('/resources', { signal: controller.signal }),
      api.get('/agents', { signal: controller.signal }),
    ]).then(([resourceResponse, agentResponse]) => {
      setResources(resourceResponse.data)
      setAgentNames(Object.fromEntries(agentResponse.data.map((agent) => [agent.id, agent.name])))
    }).catch((requestError) => {
      if (requestError.code !== 'ERR_CANCELED') setError('Resources could not be loaded. Check that the API is running.')
    }).finally(() => setLoading(false))
    return () => controller.abort()
  }, [])

  async function removeResource(resource) {
    setRemovingId(resource.id)
    setError('')
    try {
      await api.delete(`/resources/${resource.id}`)
      setResources((current) => current.filter((item) => item.id !== resource.id))
      setPendingRemoval(null)
    } catch {
      setError('The resource could not be removed. Try again.')
      setPendingRemoval(null)
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <div className="page">
      <header className="page-header"><p className="page-kicker">Knowledge library</p><h1>Resources</h1><p className="page-description">Documents available as reference context for your agents.</p></header>
      {error && <p className="form-alert" role="alert">{error}</p>}
      {loading ? <div className="list-state" role="status">Loading resources…</div> : resources.length === 0 ? (
        <section className="empty-panel compact-empty"><span className="empty-icon" aria-hidden="true">◇</span><h2>No resources yet</h2><p>Add a TXT, Markdown, or PDF file while creating or editing an agent.</p><Link className="primary-button button-link" to="/agents">Choose an agent</Link></section>
      ) : (
        <div className="library-list">
          <div className="library-head" aria-hidden="true"><span>Document</span><span>Agent</span><span>Size</span><span>Action</span></div>
          {resources.map((resource) => (
            <article className="library-row" key={resource.id}>
              <div className="library-document"><span className="resource-type">{resource.file_type === 'markdown' ? 'MD' : resource.file_type.toUpperCase()}</span><strong>{resource.filename}</strong></div>
              <Link to={`/agents/${resource.agent_id}`}>{agentNames[resource.agent_id] || `Agent #${resource.agent_id}`}</Link>
              <span>{formatBytes(resource.size_bytes)}</span>
              <button type="button" disabled={removingId === resource.id} onClick={() => setPendingRemoval(resource)}>{removingId === resource.id ? 'Removing…' : 'Remove'}</button>
            </article>
          ))}
        </div>
      )}
      {pendingRemoval && <ConfirmDialog title={`Remove ${pendingRemoval.filename}?`} description="The document and its extracted context will be permanently removed from its agent." confirmLabel="Remove resource" cancelLabel="Keep resource" busy={removingId === pendingRemoval.id} onCancel={() => setPendingRemoval(null)} onConfirm={() => removeResource(pendingRemoval)} />}
    </div>
  )
}
