import { useEffect, useRef } from 'react'
import { animate, type Mood } from '../lib/owl'

/** The living owl. It only decorates, so each screen must also say in text what Xinra does. */
export default function Owl({ mood, className = '' }: { mood: Mood; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const owl = useRef<ReturnType<typeof animate>>(null)

  useEffect(() => {
    owl.current = animate(canvas.current!)
    return () => owl.current?.stop()
  }, [])
  useEffect(() => owl.current?.setMood(mood), [mood])

  return <canvas ref={canvas} aria-hidden="true" className={className} />
}
