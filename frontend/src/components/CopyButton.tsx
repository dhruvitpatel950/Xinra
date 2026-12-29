import { useEffect, useState } from 'react'
import Icon from './Icon'

export default function CopyButton({ name, text }: { name: string; text: () => string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text())
      setCopied(true)
    } catch {
      alert('Xinra could not copy this. Select the text and copy it yourself.')
    }
  }
  return (
    <button type="button" onClick={copy} aria-label={copied ? 'Copied' : name} title={name} className="icon-button">
      <Icon name={copied ? 'check' : 'copy'} />
    </button>
  )
}
