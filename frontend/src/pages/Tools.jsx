import { useEffect, useState } from 'react'
import api from '../services/api'

export default function Tools() {
  const [tools, setTools] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.get('/tools', { signal: controller.signal })
      .then((response) => setTools(response.data))
      .catch((requestError) => {
        if (requestError.code !== 'ERR_CANCELED') setError('The tool catalog could not be loaded. Check that the API is running.')
      })
    return () => controller.abort()
  }, [])

  return (
    <div className="page">
      <header className="page-header">
        <p className="page-kicker">Controlled capabilities</p>
        <h1>Tools</h1>
        <p className="page-description">Every tool is implemented and approved in the backend before an agent can use it.</p>
      </header>
      {error && <p className="form-alert" role="alert">{error}</p>}
      {!error && tools.length === 0 && <p className="section-empty" role="status">Loading the tool catalog…</p>}
      <div className="tool-catalog">
        {tools.map((registeredTool) => (
          <article className="tool-card" key={registeredTool.key}>
            <span className="tool-card-mark" aria-hidden="true">{registeredTool.name.charAt(0)}</span>
            <div><h2>{registeredTool.name}</h2><p>{registeredTool.description}</p><code>{registeredTool.key}</code></div>
          </article>
        ))}
      </div>
    </div>
  )
}
