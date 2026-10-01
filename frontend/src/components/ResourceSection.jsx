import { useRef, useState } from 'react'
import ConfirmDialog from './ConfirmDialog'

export function formatBytes(bytes) {
  const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
  if (bytes < 1024) return `${number.format(bytes)} B`
  if (bytes < 1024 * 1024) return `${number.format(bytes / 1024)} KB`
  return `${number.format(bytes / (1024 * 1024))} MB`
}

function FileRow({ name, type, size, pending, busy, onRemove }) {
  return (
    <li className="resource-row">
      <span className="resource-type" aria-hidden="true">{type === 'markdown' ? 'MD' : type.toUpperCase()}</span>
      <span className="resource-name"><strong>{name}</strong><small>{formatBytes(size)}{pending ? ' · uploads when you save' : ' · ready as context'}</small></span>
      <button type="button" onClick={onRemove} disabled={busy}>{busy ? 'Removing…' : 'Remove'}</button>
    </li>
  )
}

export default function ResourceSection({ saved = [], pending = [], error, busyId, onAdd, onRemoveSaved, onRemovePending }) {
  const inputRef = useRef(null)
  const [pendingRemoval, setPendingRemoval] = useState(null)

  function chooseFiles(event) {
    onAdd(Array.from(event.target.files || []))
    event.target.value = ''
  }

  async function confirmRemoval() {
    await onRemoveSaved(pendingRemoval)
    setPendingRemoval(null)
  }

  return (
    <section className="builder-section" id="resources" aria-labelledby="resources-heading">
      <div className="section-heading"><div><h2 id="resources-heading">Knowledge</h2><p>Add documents the agent can use to support its answers.</p></div></div>
      <input ref={inputRef} className="visually-hidden" type="file" name="resources" aria-label="Choose resource files" accept=".txt,.md,.pdf,text/plain,text/markdown,application/pdf" multiple onChange={chooseFiles} />
      <button className="resource-dropzone" type="button" onClick={() => inputRef.current?.click()}>
        <span aria-hidden="true">＋</span>
        <strong>Add reference files</strong>
        <small>TXT, Markdown, or text-based PDF · up to 5 MB each</small>
      </button>
      {error && <p className="form-alert resource-alert" role="alert">{error}</p>}
      {(saved.length > 0 || pending.length > 0) && (
        <ul className="resource-list">
          {saved.map((resource) => <FileRow key={`saved-${resource.id}`} name={resource.filename} type={resource.file_type} size={resource.size_bytes} busy={busyId === resource.id} onRemove={() => setPendingRemoval(resource)} />)}
          {pending.map((file, index) => <FileRow key={`${file.name}-${file.size}-${file.lastModified}`} name={file.name} type={file.name.split('.').pop()?.toLowerCase() === 'md' ? 'markdown' : file.name.split('.').pop()?.toLowerCase() || 'file'} size={file.size} pending onRemove={() => onRemovePending(index)} />)}
        </ul>
      )}
      <p className="resource-guidance">Use focused documents with relevant facts. PDFs must contain selectable text.</p>
      {pendingRemoval && <ConfirmDialog title={`Remove ${pendingRemoval.filename}?`} description="The document and its extracted context will be permanently removed from this agent." confirmLabel="Remove resource" cancelLabel="Keep resource" busy={busyId === pendingRemoval.id} onCancel={() => setPendingRemoval(null)} onConfirm={confirmRemoval} />}
    </section>
  )
}
