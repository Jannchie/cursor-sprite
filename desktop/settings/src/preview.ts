import { FILES, LOOKS } from '../../shared/cat.js'
import type { Breed, Look } from './desktop'

interface Painter {
  createView(unit: number, ratio?: number, coat?: string): {
    canvas: HTMLCanvasElement
    /** 换毛色；Kimera 可以带颜色：kimera#rrggbb */
    wear(coat: string): void
    draw(pose: Float32Array, heading: number, look: { yaw: number; nod: number }, face: { shut: number }): unknown
  } | null
  sample(pose: Float32Array, clip: string, at: number): number
  shutness(pose: Float32Array): number
}

/** kitty.js 里画一只猫要用到的几样；clan 按品种分，各用各的骨骼 */
interface Kitty {
  ready: Promise<void>
  size: number
  clips: Record<string, { seconds: number; loop?: boolean }>
  clan: Record<Breed, Painter>
}

const loaded: Record<string, Promise<Kitty>> = {}
/** 两个文件定义的是同一个全局变量，加载完马上取走 */
const load = (src: string) => (loaded[src] ??= new Promise((ok, fail) => {
  const script = document.createElement('script')
  script.src = `../ui/${src}`
  script.onload = () => {
    const kitty = (window as unknown as { StickerCat: Kitty }).StickerCat
    kitty.ready.then(() => ok(kitty))
  }
  script.onerror = fail
  document.head.append(script)
}))

const HEADING = Math.PI / 4
const EVERY = 40 // 毫秒，预览不用满帧
const UNIT = 44

const painted: Partial<Record<Breed, ReturnType<typeof prepare>>> = {}
async function prepare(breed: Breed) {
  const kitty = await load(FILES[breed])
  const painter = kitty.clan[breed]
  return { kitty, painter, view: painter.createView(UNIT, window.devicePixelRatio, breed) }
}

/** 在 host 里画坐着的猫，每个品种一只；color() 是 Kimera 的颜色，lively() 为真时舔爪子。返回停止函数 */
export async function preview(host: HTMLElement, look: Look, color: () => string, lively: () => boolean): Promise<() => void> {
  const breeds = LOOKS[look] as Breed[]
  // 一页最多十几个 WebGL 画布，所以每个品种只有一个，各张卡片从它拷贝
  const ready = await Promise.all(breeds.map(breed => (painted[breed] ??= prepare(breed))))
  const cats = ready.flatMap(({ kitty, painter, view }, i) => {
    if (!view) return []
    const canvas = document.createElement('canvas')
    const scale = breeds.length > 1 ? 0.6 : 1
    canvas.width = Math.round(view.canvas.width * scale)
    canvas.height = Math.round(view.canvas.height * scale)
    canvas.style.width = `${canvas.width / window.devicePixelRatio}px`
    host.append(canvas)
    const g = canvas.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    return [{ breed: breeds[i], kitty, painter, view, canvas, g, pose: new Float32Array(kitty.size), clip: 'sit', time: Math.random() * 2 }]
  })
  let last = performance.now(), raf = 0

  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    if (now - last < EVERY) return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    for (const cat of cats) {
      const { breed, kitty, painter, view, canvas, g, pose } = cat
      cat.time += dt
      const long = kitty.clips[cat.clip].seconds
      if (cat.time >= long) {
        cat.time %= long
        cat.clip = lively() ? 'groom' : 'sit'
      } else if (cat.clip === 'sit' && lively()) {
        cat.clip = 'groom'
        cat.time = 0
      }
      const heading = HEADING + painter.sample(pose, cat.clip, cat.time / kitty.clips[cat.clip].seconds)
      if (breed === 'kimera') view.wear(breed + color())
      view.draw(pose, heading, { yaw: 0.74 * Math.cos(heading), nod: -0.087 }, { shut: painter.shutness(pose) })
      g.clearRect(0, 0, canvas.width, canvas.height)
      g.drawImage(view.canvas, 0, 0, canvas.width, canvas.height)
    }
  }
  raf = requestAnimationFrame(frame)
  return () => cancelAnimationFrame(raf)
}
