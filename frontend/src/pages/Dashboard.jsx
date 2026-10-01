import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AgentList from '../components/AgentList'
import api from '../services/api'
import Icon from '../components/Icon'
import ExecutionList from '../components/ExecutionList'

const metrics = [
  ['total_agents', 'Total agents'],
  ['executions', 'Executions'],
  ['resources', 'Resources'],
  ['tools_used', 'Tools used'],
]

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [statsError, setStatsError] = useState('')

  const loadStats = useCallback(() => {
    api.get('/dashboard/stats')
      .then((response) => { setStats(response.data); setStatsError('') })
      .catch(() => setStatsError('Dashboard statistics are unavailable.'))
  }, [])

  useEffect(() => { loadStats() }, [loadStats])

  return (
    <div className="page dashboard-page">
      <header className="page-header page-header--with-action">
        <div><h1>Workspace overview</h1><p className="page-description">Your agents, capabilities, and latest activity.</p></div>
        <Link className="primary-button button-link" to="/agents/create"><Icon name="plus" />Create agent</Link>
      </header>

      {statsError && <p className="form-alert" role="alert">{statsError}</p>}
      <section className="metrics-strip" aria-label="Workspace statistics" aria-live="polite" aria-busy={!stats}>
        {metrics.map(([key, label], index) => <div key={key}><div className="metric-heading"><p>{label}</p><Icon name={['agent', 'history', 'file', 'tool'][index]} /></div><span>{stats ? stats[key] : '—'}</span><small>{['Saved configurations', 'Recorded attempts', 'Reference documents', 'Distinct selected tools'][index]}</small></div>)}
      </section>

      <section className="dashboard-agents" aria-labelledby="recent-agents-heading">
        <div className="list-heading"><div><h2 id="recent-agents-heading">Recent agents</h2><p>Your latest saved configurations.</p></div><Link className="text-link" to="/agents">View all <span aria-hidden="true">↗</span></Link></div>
        <AgentList limit={5} onDeleted={loadStats} />
      </section>
      <section className="dashboard-activity" aria-labelledby="activity-heading"><div className="list-heading"><div><h2 id="activity-heading">Recent activity</h2><p>Results and errors from your latest runs.</p></div><Link className="text-link" to="/executions">All executions</Link></div><ExecutionList showAgent limit={3} /></section>
      <div className="workspace-guide"><Icon name="code" size={24} /><div><h2>A clear contract for every response</h2><p>Define JSON output fields in the builder, then test them with a prompt in the playground.</p></div><Link className="text-link" to="/agents/create">Configure an agent<Icon name="arrow" size={16} /></Link></div>
    </div>
  )
}
