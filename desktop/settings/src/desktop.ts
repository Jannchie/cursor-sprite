/** 主进程给的接口，见 main/settings-preload.cjs */
export type Breed = 'shorthair' | 'kimera' | 'white' | 'black' | 'tuxedo'
export type Look = Breed | 'mixed'

export interface Cat {
  look: Look
  /** Kimera 的颜色，#rrggbb；空的是原来的蓝 */
  color: string
  size: number
  /** 秒；0 是从不 */
  sleepAfter: number
  /** 指针绕猫几圈；0 是从不 */
  dizzyAfter: number
  count: number
}

export type Update =
  | { state: 'off' | 'idle' | 'checking' | 'latest' }
  | { state: 'downloading'; version: string; percent: number }
  | { state: 'ready'; version: string }
  | { state: 'error'; message: string }

export interface State {
  cat: Cat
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
  setPaused(on: boolean): Promise<void>
  setAutostart(on: boolean): Promise<void>
  checkUpdate(): Promise<void>
  installUpdate(): Promise<void>
  openLink(name: 'model' | 'license'): Promise<void>
  paint(colors: { symbol: string; background: string }): void
}

export const { desktop } = window as unknown as { desktop: Desktop }
