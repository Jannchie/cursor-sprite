/** 主进程给的接口，见 main/settings-preload.cjs */
export type Breed = keyof typeof import('../../shared/characters.js').FILES
/** Hachiware Kimera 可以带颜色；own: 开头的是导入的模型 */
export type Look = Breed | `hachiware-kimera#${string}` | `own:${string}`

export type Lang = keyof typeof import('../../shared/words.js').LANGS

export interface Cat {
  /** 桌面上的每一只，至少一只 */
  cats: Look[]
  size: number
  /** 秒；0 是从不 */
  sleepAfter: number
  /** 指针绕猫几圈；0 是从不 */
  dizzyAfter: number
  /** 走过留下爪印 */
  footprints: boolean
  /** 输入密码时背过身去 */
  shy: boolean
  /** 角色自带的跟班一起出来 */
  friends: boolean
  /** '' 是跟随系统 */
  language: Lang | ''
}

export type Update =
  | { state: 'off' | 'idle' | 'checking' | 'latest' }
  | { state: 'downloading'; version: string; percent: number }
  | { state: 'ready'; version: string }
  | { state: 'error'; message: string }

/** 随应用附带的（有 shipped）和导入的模型；同名的再导入一次，stamp 会变 */
export interface Model {
  name: string
  stamp: number
  shipped?: { title: string; author: string; license: string }
}

export interface State {
  cat: Cat
  /** 现在用的语言 */
  lang: Lang
  models: Model[]
  paused: boolean
  autostart: boolean
  /** 直接从源码运行时没有开机启动和更新 */
  packaged: boolean
  version: string
  update: Update
}

interface Desktop {
  state(): Promise<State>
  onState(listener: (state: State) => void): void
  setCat(patch: Partial<Cat>): Promise<void>
  /** 模型文件的原文，没有就是 null */
  model(name: string): Promise<string | null>
  /** 存下并加到桌面上，返回 stamp */
  saveModel(model: { name: string; text: string }): Promise<number>
  removeModel(name: string): Promise<void>
  setPaused(on: boolean): Promise<void>
  setAutostart(on: boolean): Promise<void>
  checkUpdate(): Promise<void>
  installUpdate(): Promise<void>
  openLink(name: 'model' | 'license' | 'repo'): Promise<void>
  paint(colors: { symbol: string; background: string }): void
}

export const { desktop } = window as unknown as { desktop: Desktop }
