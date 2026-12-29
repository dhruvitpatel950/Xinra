import { isDark, watchTheme } from './theme.ts'

export type Mood = 'awake' | 'listening' | 'thinking' | 'happy'
type Point = [number, number]

/** The hue and saturation of the feathers. Each agent has its own: steel is Xinra, bronze is the book agent. */
const coats = { steel: [216, 24], bronze: [30, 34] }
export type Coat = keyof typeof coats

// The left half of the owl in public/owl.svg. The right half is its mirror. I is the middle of the eye.
const corners: Record<string, Point> = {
  E: [11, 5], M: [31, 18], T: [50, 16], N: [50, 36], S: [3, 34], W: [4, 65],
  J: [21, 89], C: [50, 98], B: [50, 61], K: [33, 75], I: [29, 47],
}
const triangles = ['EMS', 'MTN', 'IMN', 'INB', 'IBK', 'IKW', 'IWS', 'ISM', 'WKJ', 'JKC', 'KBC']
const EYE = 17.5
const CREAM = '#fffbe8'
const PUPIL = '#0b1020'

export const facets = [false, true].flatMap((mirror) =>
  triangles.map((names, index) => {
    const points = [...names].map((name): Point => {
      const [x, y] = corners[name]
      return [mirror ? 100 - x : x, y]
    })
    const x = points.reduce((sum, point) => sum + point[0], 0) / 3 - 50
    const y = points.reduce((sum, point) => sum + point[1], 0) / 3 - 50
    return { points, x, y, distance: Math.hypot(x, y), shade: (index * 7) % 5 }
  }),
)

/** What the owl moves to: x and y are where it looks, from -1 to 1. */
export function pose(mood: Mood, seconds: number, pointer: Point) {
  const look: Record<Mood, Point> = {
    awake: pointer,
    listening: [0, 0.6], // down, to the message box
    thinking: [Math.cos(seconds * 2.2), Math.sin(seconds * 2.2) * 0.35 - 0.55],
    happy: [0, 0],
  }
  const [x, y] = look[mood]
  return {
    x,
    y,
    pupil: { awake: 0.52, listening: 0.74, thinking: 0.44, happy: 0.66 }[mood],
    tilt: mood === 'listening' ? 0.2 : 0,
    thinking: mood === 'thinking' ? 1 : 0,
    happy: mood === 'happy' ? 1 : 0,
  }
}

type Pose = ReturnType<typeof pose>

function draw(c: CanvasRenderingContext2D, coat: Coat, now: Pose, open: number, seconds: number, dark: boolean) {
  const [hue, saturation] = coats[coat]
  const shape = (points: Point[], color: string) => {
    c.fillStyle = c.strokeStyle = color
    c.beginPath()
    for (const point of points) c.lineTo(...point)
    c.closePath()
    c.fill()
  }
  const circle = (x: number, y: number, radius: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, radius, 0, Math.PI * 2)
    c.fill()
  }

  const size = c.canvas.width
  c.setTransform(size / 100, 0, 0, size / 100, 0, 0)
  c.clearRect(0, 0, 100, 100)
  const scale = 0.96 + 0.04 * now.happy - now.tilt * 0.5
  c.translate(50, 50)
  c.rotate(now.tilt)
  c.scale(scale, scale)
  c.translate(-50, -50)

  // The light follows the look, and goes around the owl while it thinks.
  const lightX = (now.x - 0.35) * (1 - now.thinking) + Math.cos(seconds * 2.4) * now.thinking
  const lightY = (now.y - 0.6) * (1 - now.thinking) + Math.sin(seconds * 2.4) * now.thinking
  c.lineWidth = 0.5
  for (const { points, x, y, distance, shade } of facets) {
    const light = (x * lightX + y * lightY) / distance
    const out = now.thinking * 1.5 * Math.max(0, Math.sin(seconds * 3.2 + distance * 0.09 + shade))
    c.save()
    c.translate((x / distance) * out, (y / distance) * out)
    shape(points, `hsl(${hue + x * 0.15} ${saturation}% ${(dark ? 44 : 35) + 20 * light + shade * 2.2}%)`)
    c.stroke() // closes the thin gaps between the facets
    c.restore()
  }

  for (const x of [29, 71]) {
    const y = 47
    if (open < 0.08) {
      c.strokeStyle = CREAM
      c.lineWidth = EYE * 0.2
      c.lineCap = 'round'
      c.beginPath()
      c.arc(x, y - EYE * 0.35, EYE * 0.8, 0.18 * Math.PI, 0.82 * Math.PI)
      c.stroke()
      continue
    }
    c.save()
    c.beginPath()
    c.rect(x - EYE - 1, y + EYE + 1, EYE * 2 + 2, -(EYE * 2 + 2) * open)
    c.clip()
    if (now.happy > 0.02) {
      // A round cheek comes up from below.
      c.beginPath()
      c.rect(x - EYE * 2, y - EYE * 2, EYE * 4, EYE * 6)
      c.arc(x, y + EYE * (2.35 - now.happy * 0.75), EYE * 1.25, 0, Math.PI * 2)
      c.clip('evenodd')
    }
    circle(x, y, EYE, CREAM)
    const room = EYE * (1 - now.pupil) * 0.8
    circle(x + now.x * room, y + now.y * room, EYE * now.pupil, PUPIL)
    c.restore()
  }
  shape([[44, 60], [56, 60], [50, 76]], '#ffc53d')
  shape([[50, 60], [56, 60], [50, 76]], '#f59a0c')
}

/** Draw the owl and keep it alive. It rests when nothing changes, to save power. */
export function animate(canvas: HTMLCanvasElement, coat: Coat) {
  const c = canvas.getContext('2d')!
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const listeners = new AbortController()
  const { signal } = listeners
  let mood: Mood = 'awake'
  let pointer: Point = [0, 0]
  let now = pose(mood, 0, pointer)
  let last = 0
  let frame = 0
  let blink = -1000
  let nextBlink = 0

  function wake() {
    frame ||= requestAnimationFrame(tick)
  }

  function tick(time: number) {
    frame = 0
    if (!canvas.checkVisibility({ visibilityProperty: true })) return
    const width = Math.round(canvas.clientWidth * devicePixelRatio)
    if (canvas.width !== width) canvas.width = canvas.height = width

    const goal = pose(mood, still.matches ? 0 : time / 1000, pointer)
    const step = still.matches ? 1 : 1 - Math.exp(-Math.min(50, time - last) / 130)
    last = time
    let moving = mood === 'thinking' || time < blink + 180
    for (const key of Object.keys(goal) as (keyof Pose)[]) {
      const rest = goal[key] - now[key]
      if (Math.abs(rest) > 0.002) moving = true
      now = { ...now, [key]: Math.abs(rest) > 0.002 ? now[key] + rest * step : goal[key] }
    }
    const open = Math.min(1, Math.abs(time - blink - 90) / 90)
    draw(c, coat, now, open, still.matches ? 0 : time / 1000, isDark())
    if (moving && !still.matches) wake()
  }

  function planBlink() {
    nextBlink = window.setTimeout(() => {
      if (!still.matches) blink = performance.now()
      wake()
      planBlink()
    }, 2600 + Math.random() * 3200)
  }

  addEventListener(
    'pointermove',
    (event) => {
      if (still.matches) return
      const box = canvas.getBoundingClientRect()
      const x = (event.clientX - box.x - box.width / 2) / 300
      const y = (event.clientY - box.y - box.height / 2) / 300
      const far = Math.max(1, Math.hypot(x, y))
      pointer = [x / far, y / far]
      wake()
    },
    { passive: true, signal },
  )
  const unwatchTheme = watchTheme(wake)
  planBlink()
  wake()

  return {
    setMood(next: Mood) {
      mood = next
      wake()
    },
    stop() {
      listeners.abort()
      unwatchTheme()
      clearTimeout(nextBlink)
      cancelAnimationFrame(frame)
    },
  }
}
