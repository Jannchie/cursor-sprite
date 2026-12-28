import { FILES, LOOKS } from '../../shared/cat.js'
import type { Look } from './desktop'

/** kitty.js 里画一只猫要用到的几样 */
interface Kitty {
  ready: Promise<void>
  size: number
  clips: Record<string, { seconds: number; loop?: boolean }>
  createView(unit: number, ratio?: number, coat?: string): {
    canvas: HTMLCanvasElement
    draw(pose: Float32Array, heading: number, look: { yaw: number; nod: number }, face: { shut: number }): unknown
    dispose(): void
  } | null
  sample(pose: Float32Array, clip: string, at: number): number
  shutness(pose: Float32Array): number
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

/** 在 host 里画坐着的猫，混搭是每种毛色一只；lively() 为真时舔爪子。返回停止函数 */
export async function preview(host: HTMLElement, look: Look, lively: () => boolean): Promise<() => void> {
  const coats = LOOKS[look]
  const cats = (await Promise.all(coats.map(async c => ({ c, kitty: await load(FILES[c as keyof typeof FILES]) })))).flatMap(({ c, kitty }) => {
    const view = kitty.createView(coats.length > 1 ? 30 : 48, window.devicePixelRatio, c)
    if (!view) return []
    host.append(view.canvas)
    // 姿势的数据和文件里的骨骼对应，两个文件的不能混用
    return [{ kitty, pose: new Float32Array(kitty.size), view, clip: 'sit', time: Math.random() * 2 }]
  })
  let last = performance.now(), raf = 0

  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    if (now - last < EVERY) return
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    for (const cat of cats) {
      const { kitty, pose } = cat
      cat.time += dt
      const long = kitty.clips[cat.clip].seconds
      if (cat.time >= long) {
        cat.time %= long
        cat.clip = lively() ? 'groom' : 'sit'
      } else if (cat.clip === 'sit' && lively()) {
        cat.clip = 'groom'
        cat.time = 0
      }
      const heading = HEADING + kitty.sample(pose, cat.clip, cat.time / kitty.clips[cat.clip].seconds)
      cat.view.draw(pose, heading, { yaw: 0.74 * Math.cos(heading), nod: -0.087 }, { shut: kitty.shutness(pose) })
    }
  }
  raf = requestAnimationFrame(frame)
  return () => {
    cancelAnimationFrame(raf)
    for (const { view } of cats) view.dispose()
  }
}
