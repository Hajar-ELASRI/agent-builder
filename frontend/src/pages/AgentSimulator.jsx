import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import api from '../services/api'
import ExecutionList from '../components/ExecutionList'
import JsonViewer from '../components/JsonViewer'
import Icon from '../components/Icon'

function requestErrorMessage(error, fallback) {
  const detail = error.response?.data?.detail
  if (Array.isArray(detail)) return detail.map((item) => item.msg).join(' ')
  return typeof detail === 'string' ? detail : fallback
}

function exampleValue(type) {
  if (type === 'number') return 0
  if (type === 'boolean') return false
  if (type === 'list') return []
  if (type === 'object') return {}
  return 'string'
}

export default function AgentSimulator() {
  const { id } = useParams()
  const [agent, setAgent] = useState(null)
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [historyVersion, setHistoryVersion] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    api.get(`/agents/${id}`, { signal: controller.signal })
      .then((response) => {
        setAgent(response.data)
      })
      .catch((requestError) => {
        if (requestError.code !== 'ERR_CANCELED') setError(requestErrorMessage(requestError, 'The agent could not be loaded.'))
      })
      .finally(() => setLoading(false))
    return () => controller.abort()
  }, [id])

  async function runAgent(event) {
    event.preventDefault()
    setRunning(true)
    setError('')
    setResult(null)
    try {
      const response = await api.post(`/agents/${id}/execute`, {
        prompt: prompt.trim(),
      }, { timeout: 70000 })
      setResult(response.data)
    } catch (requestError) {
      setError(requestErrorMessage(requestError, 'The agent could not complete this run.'))
    } finally {
      setRunning(false)
      setHistoryVersion((current) => current + 1)
    }
  }

  function sendWithKeyboard(event) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && prompt.trim() && !running) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  if (loading) return <div className="page"><p className="page-kicker">Simulator</p><h1>Loading agent…</h1></div>
  if (!agent) return <div className="page"><p className="page-kicker">Simulator</p><h1>Agent unavailable</h1>{error && <p className="form-alert" role="alert">{error}</p>}<Link className="back-link" to="/agents">Back to agents</Link></div>

  return (
    <div className="page simulator-page">
      <header className="page-header page-header--with-action">
        <div><h1>{agent.name}</h1><p className="page-description">Test a prompt and inspect the structured response.</p></div>
        <Link className="secondary-button button-link" to={`/agents/${id}/edit`}>Edit configuration</Link>
      </header>
      <div className="playground-context"><span><Icon name="agent" size={16} />Playground</span><span>{agent.output_schema.length || 1} JSON {(agent.output_schema.length || 1) === 1 ? 'field' : 'fields'}</span><span>{agent.resources.length} resources</span><span>{agent.tool_keys.length} tools</span><span>{agent.external_apis.length} API connections</span></div>

      <div className="simulator-layout">
        <form className="simulator-form" onSubmit={runAgent}>
          <div className="simulator-panel-heading"><div><h2>Your prompt</h2><p>Include the context and outcome you need.</p></div><Icon name="send" /></div>
          <div className="prompt-composer">
            <label htmlFor="agent-prompt">Prompt</label>
            <textarea
              id="agent-prompt"
              name="prompt"
              autoComplete="off"
              spellCheck
              rows={9}
              maxLength={20000}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={sendWithKeyboard}
              placeholder="Describe what you need the agent to do…"
              required
            />
            <div className="composer-meta"><span>Ctrl + Enter to send</span><span>{prompt.length.toLocaleString()} / 20,000</span></div>
          </div>
          {error && <p className="form-alert" role="alert">{error}</p>}
          <button className="primary-button" type="submit" disabled={running || !prompt.trim()}><Icon name="send" size={16} />{running ? 'Generating JSON…' : 'Send prompt'}</button>
          <p className="playground-note">Each prompt starts an independent run using this agent's instructions.</p>
        </form>

        <section className={`result-panel${result ? ' result-panel--ready' : ''}`} aria-live="polite" aria-busy={running} aria-labelledby="result-heading">
          <div className="simulator-panel-heading"><div><h2 id="result-heading">JSON response</h2><p>{result ? agent.output_schema.length ? 'Validated against the output contract' : 'Response packaged as JSON' : 'The output contract is shown below'}</p></div>{result ? <span className="result-status">{result.status}</span> : <Icon name="code" />}</div>
          {running && <div className="result-placeholder"><span className="running-mark" aria-hidden="true">✦</span><p>The agent is reasoning and may call its selected tools.</p></div>}
          {!running && !result && <JsonViewer preview value={agent.output_schema.length > 0 ? Object.fromEntries(agent.output_schema.map((field) => [field.name, exampleValue(field.type)])) : { response: 'string' }} />}
          {result && <>
            <JsonViewer value={result.output} filename={`agent-${agent.id}-response.json`} />
            <dl className="execution-meta"><div><dt>Execution time</dt><dd>{result.execution_time_ms} ms</dd></div><div><dt>Tools used</dt><dd>{result.tools_used.length > 0 ? result.tools_used.join(', ') : 'None'}</dd></div></dl>
          </>}
        </section>
      </div>
      <section className="simulator-history" aria-labelledby="agent-history-heading">
        <div className="list-heading"><div><h2 id="agent-history-heading">Run history</h2><p>The five latest attempts for this agent.</p></div><Link className="text-link" to="/executions">All executions</Link></div>
        <ExecutionList agentId={Number(id)} limit={5} refreshKey={historyVersion} />
      </section>
      <Link className="back-link" to={`/agents/${id}`}>Back to agent details</Link>
    </div>
  )
}
