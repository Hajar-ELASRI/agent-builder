import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="page">
      <header className="page-header">
        <p className="page-kicker">Page not found</p>
        <h1>This page does not exist.</h1>
        <p className="page-description">Check the address or return to your workspace.</p>
        <Link className="text-link" to="/dashboard">Go to dashboard <span aria-hidden="true">↗</span></Link>
      </header>
    </div>
  )
}
