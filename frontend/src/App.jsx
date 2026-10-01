import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import AgentBuilder from './pages/AgentBuilder'
import AgentDetails from './pages/AgentDetails'
import AgentSimulator from './pages/AgentSimulator'
import Agents from './pages/Agents'
import Dashboard from './pages/Dashboard'
import NotFound from './pages/NotFound'
import Resources from './pages/Resources'
import Tools from './pages/Tools'
import Executions from './pages/Executions'
import ErrorBoundary from './components/ErrorBoundary'
import api from './services/api'
import Icon from './components/Icon'

const navigation = [
  { label: 'Overview', to: '/dashboard', icon: 'overview', group: 'Workspace' },
  { label: 'Agents', to: '/agents', icon: 'agent', group: 'Workspace' },
  { label: 'Executions', to: '/executions', icon: 'history', group: 'Workspace' },
  { label: 'Resources', to: '/resources', icon: 'file', group: 'Capabilities' },
  { label: 'Tools', to: '/tools', icon: 'tool', group: 'Capabilities' },
]

function ApiStatus() {
  const [status, setStatus] = useState('checking')

  useEffect(() => {
    const controller = new AbortController()
    api.get('/health', { signal: controller.signal })
      .then(() => setStatus('online'))
      .catch((error) => {
        if (error.code !== 'ERR_CANCELED') setStatus('offline')
      })
    return () => controller.abort()
  }, [])

  const labels = {
    checking: 'Checking API',
    online: 'Backend connected',
    offline: 'Backend offline',
  }

  return <span className={`api-status api-status--${status}`} role="status"><i aria-hidden="true" />{labels[status]}</span>
}

export default function App() {
  const location = useLocation()
  const currentSection = navigation.find((item) => location.pathname.startsWith(item.to))?.label || 'Agents'

  useEffect(() => {
    const section = location.pathname.split('/').filter(Boolean)[0]
    const titles = { dashboard: 'Dashboard', agents: 'Agents', resources: 'Resources', executions: 'Executions', tools: 'Tools' }
    document.title = `${titles[section] || 'Agent Builder'} · Agent Builder`
  }, [location.pathname])

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="sidebar">
        <Link className="brand" to="/dashboard" aria-label="Agent Builder home"><span className="brand-mark"><Icon name="agent" size={22} /></span><span>Agent Builder<small>Configuration studio</small></span></Link>
        <div className="workspace-switch"><span className="workspace-avatar">L</span><span>Local workspace<small>Personal environment</small></span></div>
        <nav aria-label="Primary navigation">
          {['Workspace', 'Capabilities'].map((group) => <div className="nav-group" key={group}><p>{group}</p>{navigation.filter((item) => item.group === group).map((item) => <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => isActive ? 'active' : ''}><Icon name={item.icon} />{item.label}</NavLink>)}</div>)}
        </nav>
        <Link className="sidebar-create" to="/agents/create"><Icon name="plus" />Create agent</Link>
        <div className="sidebar-note"><span className="local-dot" />Local development<p>Your configurations stay in this workspace.</p></div>
      </aside>
      <div className="content-column">
        <header className="topbar"><div className="breadcrumbs"><span>Workspace</span><span aria-hidden="true">/</span><strong>{currentSection}</strong>{location.pathname.includes('/create') && <><span aria-hidden="true">/</span><span>New agent</span></>}{location.pathname.includes('/execute') && <><span aria-hidden="true">/</span><span>Playground</span></>}</div><ApiStatus /></header>
        <main id="main-content" tabIndex={-1}>
          <ErrorBoundary resetKey={location.pathname}><Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/agents" element={<Agents />} />
            <Route path="/agents/create" element={<AgentBuilder />} />
            <Route path="/agents/:id/edit" element={<AgentBuilder />} />
            <Route path="/agents/:id/execute" element={<AgentSimulator />} />
            <Route path="/agents/:id" element={<AgentDetails />} />
            <Route path="/resources" element={<Resources />} />
            <Route path="/executions" element={<Executions />} />
            <Route path="/tools" element={<Tools />} />
            <Route path="*" element={<NotFound />} />
          </Routes></ErrorBoundary>
        </main>
      </div>
    </div>
  )
}
