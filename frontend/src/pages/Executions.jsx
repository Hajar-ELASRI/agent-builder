import ExecutionList from '../components/ExecutionList'

export default function Executions() {
  return (
    <div className="page">
      <header className="page-header"><p className="page-kicker">Operational journal</p><h1>Executions</h1><p className="page-description">Review recent agent runs, their duration, tool usage, inputs, and outcomes.</p></header>
      <ExecutionList showAgent />
    </div>
  )
}
