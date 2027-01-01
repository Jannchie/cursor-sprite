// The few things Electron cannot tell: mouse buttons outside its own windows, what is fullscreen,
// the wheel, and a window move in physical pixels. No hooks, so nothing here can slow the pointer down.
import koffi from 'koffi'
import { turnIn } from './wheel.js'

const user32 = koffi.load('user32.dll')
const shcore = koffi.load('shcore.dll')
const POINT = koffi.struct('POINT', { x: 'int', y: 'int' })
const RECT = koffi.struct('RECT', { left: 'int', top: 'int', right: 'int', bottom: 'int' })
koffi.struct('MONITORINFO', { cbSize: 'uint', rcMonitor: RECT, rcWork: RECT, dwFlags: 'uint' })
koffi.proto('int __stdcall MonitorEnumProc(intptr monitor, intptr hdc, RECT *rect, intptr data)')

const GetCursorPos = user32.func('int __stdcall GetCursorPos(_Out_ POINT *at)')
const GetAsyncKeyState = user32.func('short __stdcall GetAsyncKeyState(int key)')
const GetSystemMetrics = user32.func('int __stdcall GetSystemMetrics(int index)')
const WindowFromPoint = user32.func('intptr __stdcall WindowFromPoint(POINT at)')
const GetAncestor = user32.func('intptr __stdcall GetAncestor(intptr hwnd, uint flags)')
const GetWindowRect = user32.func('int __stdcall GetWindowRect(intptr hwnd, _Out_ RECT *rect)')
const GetClassNameW = user32.func('int __stdcall GetClassNameW(intptr hwnd, _Out_ uint16 *name, int max)')
const MonitorFromPoint = user32.func('intptr __stdcall MonitorFromPoint(POINT at, uint flags)')
const GetMonitorInfoW = user32.func('int __stdcall GetMonitorInfoW(intptr monitor, _Inout_ MONITORINFO *info)')
const EnumDisplayMonitors = user32.func('int __stdcall EnumDisplayMonitors(intptr hdc, intptr clip, MonitorEnumProc *f, intptr data)')
const SetWindowPos = user32.func('int __stdcall SetWindowPos(intptr hwnd, intptr after, int x, int y, int w, int h, uint flags)')
const GetDpiForMonitor = shcore.func('int __stdcall GetDpiForMonitor(intptr monitor, int type, _Out_ uint *x, _Out_ uint *y)')

koffi.struct('RAWINPUTDEVICE', { usUsagePage: 'ushort', usUsage: 'ushort', dwFlags: 'uint', hwndTarget: 'intptr' })
const RegisterRawInputDevices = user32.func('int __stdcall RegisterRawInputDevices(RAWINPUTDEVICE *devices, uint n, uint size)')
const GetRawInputData = user32.func('uint __stdcall GetRawInputData(intptr input, uint command, _Out_ uint8 *data, _Inout_ uint *size, uint header)')

export const WINDOW = {
  thickFrame: false,
  type: 'toolbar', // not listed by Alt+Tab
}
export const SECRET_FIELD = 'secret-field.js'
export const ONE_MONITOR = false

const WM_INPUT = 0x00ff
const TOPMOST = -1, NOSIZE = 1, NOMOVE = 2, NOACTIVATE = 0x10
const [LEFT, RIGHT, MIDDLE] = [1, 2, 4] // virtual keys, and by luck also the bits of MouseEvent.buttons

/** Null while the pointer is on another desktop, such as the lock screen. */
function cursor() {
  const at = {}
  return GetCursorPos(at) ? at : null
}

/** Have a window told of the mouse wherever the pointer is, by WM_INPUT. It takes nothing from the window under it. */
function listenToMouse(hwnd) {
  const MOUSE = { usUsagePage: 1, usUsage: 2, dwFlags: 0x100 /* also in the background */, hwndTarget: hwnd }
  if (!RegisterRawInputDevices([MOUSE], 1, koffi.sizeof('RAWINPUTDEVICE'))) console.error('no raw input: the cat will not see the wheel')
}

const raw = Buffer.alloc(64), size = [0]
/** The RAWINPUT a WM_INPUT is about, or null. The buffer is used again by the next call. */
function rawInput(handle) {
  size[0] = raw.length
  return GetRawInputData(handle, 0x10000003, raw, size, 24) >>> 0 === 0xffffffff ? null : raw
}

const ctrlDown = () => GetAsyncKeyState(0x11) < 0

/** Make a window the one the cats are in. `wheel` is told of every turn while `awake()`. */
export function attach(window, wheel, awake) {
  const hwnd = Number(window.getNativeWindowHandle().readBigUInt64LE())
  window.hookWindowMessage(WM_INPUT, (_, input) => {
    const raw = awake() && rawInput(input.readBigInt64LE())
    const turn = raw ? turnIn(raw) : 0
    if (turn) wheel.add(turn, ctrlDown())
  })
  listenToMouse(hwnd)
  return { place: (rect) => place(hwnd, rect), raise: () => raise(hwnd) }
}

/** Where the pointer is and which buttons are down; `tapped` are those pressed since the last reading. */
export function pointer() {
  const at = cursor()
  if (!at) return null
  const swapped = GetSystemMetrics(23) !== 0 // keys are the physical buttons
  let buttons = 0, tapped = 0
  for (const bit of [LEFT, RIGHT, MIDDLE]) {
    const state = GetAsyncKeyState(swapped && bit !== MIDDLE ? 3 - bit : bit)
    if (state < 0) buttons |= bit
    if (state & 1) tapped |= bit
  }
  return { ...at, buttons, tapped }
}

function place(hwnd, [x, y, w, h]) {
  const r = {}
  GetWindowRect(hwnd, r) // asked each time, as Windows itself resizes it on the way to another monitor
  if (r.left === x && r.top === y && r.right === x + w && r.bottom === y + h) return
  SetWindowPos(hwnd, TOPMOST, x, y, w, h, NOACTIVATE)
}

function raise(hwnd) {
  SetWindowPos(hwnd, TOPMOST, 0, 0, 0, 0, NOMOVE | NOSIZE | NOACTIVATE)
}

/** All monitors, in physical pixels. */
export function monitors() {
  const list = []
  EnumDisplayMonitors(0, 0, (monitor) => {
    const r = monitorRect(monitor), dpi = [96]
    GetDpiForMonitor(monitor, 0, dpi, [96])
    if (r) list.push({ x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top, scale: dpi[0] / 96 })
    return 1
  }, 0)
  return list
}

function monitorRect(monitor) {
  const info = { cbSize: 40, rcMonitor: {}, rcWork: {}, dwFlags: 0 }
  for (const r of [info.rcMonitor, info.rcWork]) Object.assign(r, { left: 0, top: 0, right: 0, bottom: 0 })
  return GetMonitorInfoW(monitor, info) ? info.rcMonitor : null
}

/**
 * Whether the program under the pointer has its whole monitor to itself: a game, a video, a slide show.
 * Asked of the pointer's monitor only, so the cat still has the other ones.
 */
export function pointerOverFullscreen() {
  const at = cursor()
  if (!at) return false
  const top = GetAncestor(WindowFromPoint(at), 2) // the cat's own window lets the point through
  const r = {}
  if (!top || !GetWindowRect(top, r)) return false
  const name = new Uint16Array(64), n = GetClassNameW(top, name, 64)
  if (['Progman', 'WorkerW'].includes(String.fromCharCode(...name.subarray(0, n)))) return false // the desktop itself
  const m = monitorRect(MonitorFromPoint(at, 2))
  return !!m && r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom
}
