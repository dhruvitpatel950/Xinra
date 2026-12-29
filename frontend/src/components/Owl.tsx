import { useEffect, useRef } from 'react'
import { animate, type Coat, type Mood } from '../lib/owl'

type Props = { mood: Mood; coat?: Coat; className?: string }

/** The living owl. It only decorates, so each screen must also say in text what Xinra does. */
export default function Owl({ mood, coat = 'steel', className = '' }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const owl = useRef<ReturnType<typeof animate>>(null)

  useEffect(() => {
    owl.current = animate(canvas.current!, coat)
    return () => owl.current?.stop()
  }, [coat])
  useEffect(() => owl.current?.setMood(mood), [mood])

  return <canvas ref={canvas} aria-hidden="true" className={className} />
}
