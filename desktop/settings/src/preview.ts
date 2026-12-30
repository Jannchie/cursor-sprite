import { reactive } from 'vue'
import { FILES, isModelName, LARGEST } from '../../shared/characters.js'
import { load as loadEngine } from '../../shared/load.js'
import { T } from './lang'
import { type Breed, desktop, type Model } from './desktop'

interface Painter {
  createView(unit: number, ratio?: number, coat?: string): {
    canvas: HTMLCanvasElement
    /** 换毛色；Hachiware Kimera 可以带颜色：hachiware-kimera#rrggbb */
    wear(coat: string): void
    draw(pose: Float32Array, heading: number, look: { yaw: number; nod: number }, face: { shut: number }): unknown
    dispose(): void
  } | null
  sample(pose: Float32Array, clip: string, at: number): number
  shutness(pose: Float32Array): number
  /** 一个姿势有多少个数，随骨骼多少而不同 */
  size: number
  /** 这三样只有导入的猫有 */
  title?: string
  author?: string
  license?: string
  /** 跟着它的几只 */
  friends?: string[]
}

/** cursor-sprite.js 里画一只猫要用到的几样；clan 按品种分，各用各的骨骼 */
interface Kitty {
  ready: Promise<void>
  clips: Record<string, { seconds: number; loop?: boolean }>
  clan: Record<string, Painter>
  /** 载入模型或配方，返回名字；不能用就抛错，message 里逐条写着原因 */
  load(source: string): Promise<string>
}

const load = loadEngine as (file: string) => Promise<Kitty>

const HEADING = Math.PI / 4
const EVERY = 40 // 毫秒，预览不用满帧
const UNIT = 44

type View = NonNullable<ReturnType<Painter['createView']>>

/** 摆出 clip 在 at（0–1）时的姿势，脸朝着看的人 */
function draw(painter: Painter, view: View, pose: Float32Array, clip: string, at: number) {
  const heading = HEADING + painter.sample(pose, clip, at)
  view.draw(pose, heading, { yaw: 0.74 * Math.cos(heading), nod: -0.087 }, { shut: painter.shutness(pose) })
}

/** 一页最多十几个 WebGL 画布，所以每种骨骼只有一个，各张卡片从它拷贝 */
const views = new Map<Painter, View | null>()
async function prepare(breed: Breed) {
  const kitty = await load(FILES[breed])
  const painter = kitty.clan[breed]
  if (!views.has(painter)) views.set(painter, painter.createView(UNIT, window.devicePixelRatio, breed))
  return { kitty, painter, view: views.get(painter)! }
}

/** 和 view 一样大的画布 */
function canvasLike(view: View) {
  const canvas = document.createElement('canvas')
  canvas.width = view.canvas.width
  canvas.height = view.canvas.height
  canvas.style.width = `${canvas.width / window.devicePixelRatio}px`
  return canvas
}

/** 在 host 里画一只坐着的猫；look() 是现在的样子，lively() 为真时舔爪子。返回停止函数 */
export async function preview(host: HTMLElement, breed: Breed, look: () => string, lively: () => boolean): Promise<() => void> {
  const { kitty, painter, view } = await prepare(breed)
  if (!view) return () => {}
  const canvas = canvasLike(view)
  host.append(canvas)
  const g = canvas.getContext('2d')!, pose = new Float32Array(painter.size)
  let clip = 'sit', time = Math.random() * 2, last = performance.now(), raf = 0, visible = true
  const watcher = new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting })
  watcher.observe(host)

  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    if (!visible || now - last < EVERY) return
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
    view.wear(look())
    draw(painter, view, pose, clip, time / kitty.clips[clip].seconds)
    g.clearRect(0, 0, canvas.width, canvas.height)
    g.drawImage(view.canvas, 0, 0)
  }
  raf = requestAnimationFrame(frame)
  return () => { cancelAnimationFrame(raf); watcher.disconnect() }
}

/** 已经载入的导入的猫，按名字 */
export const owned = reactive<Record<string, { stamp: number; title: string; author: string; license: string; friends: boolean }>>({})
/** 文件坏了、载入不了的 */
export const unusable = reactive(new Set<string>())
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
  const { title = name, author = '', license = '', friends } = kitty.clan[name]
  unusable.delete(name)
  owned[name] = { stamp, title, author, license, friends: !!friends }
}

/** 校验、保存并加上一个模型；不能用就抛错，message 可以直接显示 */
export async function importModel(file: File) {
  if (file.size > LARGEST) throw new Error(T.value.tooBig)
  const text = await file.text()
  if (!text.includes('{')) throw new Error(T.value.noJson) // 引擎会把它当成地址
  const kitty = await load(FILES.shorthair)
  await shown()
  await inTurn(async () => {
    const name = await kitty.load(text)
    if (!isModelName(name)) throw new Error(T.value.badName(name))
    let stamp: number
    try { stamp = await desktop.saveModel({ name, text }) } catch { throw new Error(T.value.notSaved) }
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
  draw(painter, view, new Float32Array(painter.size), 'sit', 0)
  const canvas = canvasLike(view)
  canvas.getContext('2d')!.drawImage(view.canvas, 0, 0)
  view.dispose()
  host.replaceChildren(canvas)
})
