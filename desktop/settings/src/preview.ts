import { reactive } from 'vue'
import { breedsOf, FILES, isModelName } from '../../shared/cat.js'
import { type Breed, desktop, type Look, type Model } from './desktop'

interface Painter {
  createView(unit: number, ratio?: number, coat?: string): {
    canvas: HTMLCanvasElement
    /** 换毛色；Kimera 可以带颜色：kimera#rrggbb */
    wear(coat: string): void
    draw(pose: Float32Array, heading: number, look: { yaw: number; nod: number }, face: { shut: number }): unknown
    dispose(): void
  } | null
  sample(pose: Float32Array, clip: string, at: number): number
  shutness(pose: Float32Array): number
  /** 这三样只有导入的猫有 */
  title?: string
  author?: string
  license?: string
}

/** kitty.js 里画一只猫要用到的几样；clan 按品种分，各用各的骨骼 */
interface Kitty {
  ready: Promise<void>
  size: number
  clips: Record<string, { seconds: number; loop?: boolean }>
  clan: Record<string, Painter>
  /** 载入模型或配方，返回名字；不能用就抛错，message 里逐条写着原因 */
  load(source: string): Promise<string>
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
  const breeds = breedsOf(look) as Breed[]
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

/** 已经载入的导入的猫，按名字 */
export const owned = reactive<Record<string, { stamp: number; title: string; author: string; license: string }>>({})
/** 文件坏了、载入不了的 */
export const unusable = reactive(new Set<string>())
const LARGEST = 8 * 1024 * 1024 // 和 main/models.js 一样
/** 让界面先画出来：载入一只要占住线程一秒左右 */
const shown = () => new Promise(ok => requestAnimationFrame(() => setTimeout(ok)))

let turn: Promise<unknown> = Promise.resolve()
/** 一只一只来 */
const inTurn = <T>(f: () => Promise<T>): Promise<T> => {
  const mine = turn.then(f)
  turn = mine.catch(() => {})
  return mine
}

function note(kitty: Kitty, name: string, stamp: number) {
  const { title = name, author = '', license = '' } = kitty.clan[name]
  unusable.delete(name)
  owned[name] = { stamp, title, author, license }
}

/** 校验、保存并换上一个模型；不能用就抛错，message 可以直接显示 */
export async function importModel(file: File) {
  if (file.size > LARGEST) throw new Error('文件超过 8 MB')
  const text = await file.text()
  if (!text.includes('{')) throw new Error('文件里没有 JSON') // 引擎会把它当成地址
  const kitty = await load(FILES.shorthair)
  await shown()
  await inTurn(async () => {
    const name = await kitty.load(text)
    if (!isModelName(name)) throw new Error(`"${name}" 不能用作名字，请换一个`)
    let stamp: number
    try { stamp = await desktop.saveModel({ name, text }) } catch { throw new Error('没能保存到磁盘') }
    note(kitty, name, stamp)
  })
}

/** 在 host 里画一张导入的猫的静止像。每只只临时占一个 WebGL 画布，导入多少都不会超出上限 */
export const portrait = (host: HTMLElement, { name, stamp }: Model) => inTurn(async () => {
  const kitty = await load(FILES.shorthair)
  if (owned[name]?.stamp !== stamp) {
    const text = await desktop.model(name)
    if (!text) throw new Error('文件不见了')
    await shown()
    if (await kitty.load(text) !== name) throw new Error('名字和文件名不一致')
    note(kitty, name, stamp)
  }
  const painter = kitty.clan[name]
  const view = painter.createView(UNIT, window.devicePixelRatio, name)
  if (!view) return
  const pose = new Float32Array(kitty.size)
  const heading = HEADING + painter.sample(pose, 'sit', 0)
  view.draw(pose, heading, { yaw: 0.74 * Math.cos(heading), nod: -0.087 }, { shut: painter.shutness(pose) })
  const canvas = document.createElement('canvas')
  canvas.width = view.canvas.width
  canvas.height = view.canvas.height
  canvas.style.width = `${canvas.width / window.devicePixelRatio}px`
  canvas.getContext('2d')!.drawImage(view.canvas, 0, 0)
  view.dispose()
  host.replaceChildren(canvas)
})
