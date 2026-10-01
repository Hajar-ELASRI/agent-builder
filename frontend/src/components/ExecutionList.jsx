import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../services/api'
import JsonViewer from './JsonViewer'

function formatMoment(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export default function ExecutionList({ agentId, limit = 50, showAgent = false, refreshKey = 0 }) {
  const [executions, setExecutions] = useState([])
  const [agentNames, setAgentNames] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    const requests = [api.get('/executions', { params: { agent_id: agentId || undefined, limit }, signal: controller.signal })]
    if (showAgent) requests.push(api.get('/agents', { signal: controller.signal }))
    Promise.all(requests).then(([executionResponse, agentResponse]) => {
      setExecutions(executionResponse.data)
      if (agentResponse) setAgentNames(Object.fromEntries(agentResponse.data.map((agent) => [agent.id, agent.name])))
    }).catch((requestError) => {
      if (requestError.code !== 'ERR_CANCELED') setError('Execution history could not be loaded.')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [agentId, limit, refreshKey, showAgent])

  if (loading) return <div className="list-state" role="status">Loading execution history…</div>
  if (error) return <p className="form-alert" role="alert">{error}</p>
  if (executions.length === 0) return <div className="execution-empty"><span aria-hidden="true">◇</span><p>No executions recorded yet.</p></div>

  return (
    <div className="execution-list">
      {executions.map((execution) => (
        <article className="execution-row" key={execution.id}>
          <div className="execution-summary">
            <span className={`run-status run-status--${execution.status}`}>{execution.status}</span>
            <div className="run-identity">
              {showAgent && <Link to={`/agents/${execution.agent_id}`}>{agentNames[execution.agent_id] || `Agent #${execution.agent_id}`}</Link>}
              <time dateTime={execution.created_at}>{formatMoment(execution.created_at)}</time>
            </div>
            <span className="run-duration">{Math.round(execution.execution_time_ms)} ms</span>
            <span className="run-tools">{execution.tools_used.length > 0 ? execution.tools_used.join(', ') : 'No tools'}</span>
          </div>
          <details className="execution-details">
            <summary>Inspect input and output</summary>
            <div className="execution-payloads">
              <section><h3>Input</h3><JsonViewer value={execution.input_data} filename={`run-${execution.id}-input.json`} /></section>
              <section><h3>{execution.status === 'success' ? 'Output' : 'Error'}</h3>{execution.status === 'success' ? <JsonViewer value={execution.output_data} filename={`run-${execution.id}-output.json`} /> : <pre>{execution.error_message}</pre>}</section>
            </div>
          </details>
        </article>
      ))}
    </div>
  )
}
