import { Component } from 'react'
export default class ErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidUpdate(previousProps) {
    if (this.state.hasError && previousProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false })
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="page">
          <header className="page-header"><p className="page-kicker">Interface error</p><h1>This view could not be displayed.</h1><p className="page-description">Reload the application. If the problem continues, restart the frontend development server.</p><button className="primary-button" type="button" onClick={() => window.location.reload()}>Reload application</button></header>
        </div>
      )
    }
    return this.props.children
  }
}
