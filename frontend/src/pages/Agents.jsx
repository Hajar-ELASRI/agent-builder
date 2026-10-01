import { Link } from 'react-router-dom'
import AgentList from '../components/AgentList'
import Icon from '../components/Icon'

export default function Agents() {
  return (
    <div className="page">
      <header className="page-header page-header--with-action">
        <div><h1>Agents</h1><p className="page-description">Manage instructions, output contracts, and connected capabilities.</p></div>
        <Link className="primary-button button-link" to="/agents/create"><Icon name="plus" />Create agent</Link>
      </header>
      <AgentList />
    </div>
  )
}
