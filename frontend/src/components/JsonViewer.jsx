import { useEffect, useState } from 'react'
import Icon from './Icon'

function highlighted(text) {
  const pattern = /("(?:\\.|[^"\\])*"\s*:|"(?:\\.|[^"\\])*"|\btrue\b|\bfalse\b|\bnull\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g
  return text.split(pattern).map((token, index) => {
    const kind = /"\s*:$/.test(token) ? 'key' : token.startsWith('"') ? 'string' : /^(true|false|null)$/.test(token) ? 'literal' : /^-?\d/.test(token) ? 'number' : ''
    return kind ? <span key={index} className={`json-token--${kind}`}>{token}</span> : token
  })
}

export default function JsonViewer({ value, filename = 'response.json', preview = false }) {
  const [copyState, setCopyState] = useState('')
  const [downloadUrl, setDownloadUrl] = useState('')
  const text = JSON.stringify(value, null, 2) ?? 'null'

  useEffect(() => {
    if (preview) return undefined
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    setDownloadUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [text, preview])

  useEffect(() => {
    if (!copyState) return undefined
    const timer = window.setTimeout(() => setCopyState(''), 2400)
    return () => window.clearTimeout(timer)
  }, [copyState])

  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopyState('Copied') }
    catch { setCopyState('Select the JSON to copy') }
  }

  return <div className={`json-viewer${preview ? ' json-viewer--preview' : ''}`}>
    <div className="json-toolbar"><span><Icon name="code" size={15} />{preview ? 'Output schema preview' : filename}</span>{!preview && <div><button type="button" onClick={copy} aria-label={`Copy ${filename}`}><Icon name={copyState === 'Copied' ? 'check' : 'copy'} size={15} />Copy</button><a href={downloadUrl || undefined} download={filename} aria-label={`Download ${filename}`}><Icon name="download" size={15} />Download</a></div>}</div>
    <pre tabIndex={0} aria-label={preview ? 'Expected JSON structure' : 'JSON response'}><code>{highlighted(text)}</code></pre>
    {copyState && <p className="json-copy-status" role="status">{copyState}</p>}
  </div>
}
