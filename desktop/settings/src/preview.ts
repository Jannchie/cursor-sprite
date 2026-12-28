import { LOOKS } from '../../shared/cat.js'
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

/** 在 host 里画一只坐着的猫；lively() 为真时舔爪子。返回停止函数 */
export async function preview(host: HTMLElement, look: Look, lively: () => boolean): Promise<() => void> {
  const { script, coat } = LOOKS[look] as { script: string; coat?: string }
  const kitty = await load(script)
  const view = kitty.createView(52, window.devicePixelRatio, coat)
  if (!view) return () => {}
  host.append(view.canvas)
  const pose = new Float32Array(kitty.size)
  let clip = 'sit', time = Math.random() * 2, last = performance.now(), raf = 0

  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    if (now - last < EVERY) return
    time += Math.min(0.1, (now - last) / 1000)
    last = now
    const long = kitty.clips[clip].seconds
    if (time >= long) {
      time %= long
      clip = lively() ? 'groom' : 'sit'
    } else if (clip === 'sit' && lively()) {
      clip = 'groom'
      time = 0
    }
    const heading = HEADING + kitty.sample(pose, clip, time / kitty.clips[clip].seconds)
    view!.draw(pose, heading, { yaw: 0.74 * Math.cos(heading), nod: -0.087 }, { shut: kitty.shutness(pose) })
  }
  raf = requestAnimationFrame(frame)
  return () => {
    cancelAnimationFrame(raf)
    view.dispose()
  }
}
