// A process of its own, run only while the setting is on: tells whether the keyboard focus is in a
// password field, and where that is. It asks UI Automation for two things about the focused control,
// "is it a password field" and its rectangle; never for its name or text. No keys are read. In a
// process of its own because the answer comes from the program in front, which may be slow or stuck.
import koffi from 'koffi'

const EVERY = 150 // ms between looks at whether there was any input
// It asks at the first looks after an input, then once a second for ten seconds: a page may move the
// focus late, and a browser takes a moment to answer the first time. After that it is quiet.
const due = (looks) => looks < 4 || (looks < 70 && looks % 7 === 0)

const ole32 = koffi.load('ole32.dll'), user32 = koffi.load('user32.dll')
const CoInitializeEx = ole32.func('int __stdcall CoInitializeEx(void *reserved, uint how)')
const CoCreateInstance = ole32.func('int __stdcall CoCreateInstance(const uint8 *id, void *outer, uint where, const uint8 *as, _Out_ void **made)')
koffi.struct('LASTINPUTINFO', { cbSize: 'uint', dwTime: 'uint' })
const GetLastInputInfo = user32.func('int __stdcall GetLastInputInfo(_Inout_ LASTINPUTINFO *info)') // when, not what
const GetForegroundWindow = user32.func('intptr __stdcall GetForegroundWindow()')
const RECT = koffi.struct('RECT', { left: 'int', top: 'int', right: 'int', bottom: 'int' })

const guid = (text) => {
  const b = Buffer.from(text.replaceAll('-', ''), 'hex')
  b.subarray(0, 4).reverse(); b.subarray(4, 6).reverse(); b.subarray(6, 8).reverse()
  return b
}
/** The nth method of a COM object, as a function that takes the object first. */
const method = (n, type) => (it, ...rest) => koffi.call(koffi.decode(koffi.decode(it, 'void *'), n * 8, 'void *'), type, it, ...rest)
const release = method(2, koffi.proto('uint __stdcall Release(void *it)'))
const focusedElement = method(8, koffi.proto('int __stdcall GetFocusedElement(void *it, _Out_ void **element)'))
const isPassword = method(35, koffi.proto('int __stdcall IsPassword(void *it, _Out_ int *yes)'))
const rectangle = method(43, koffi.proto('int __stdcall BoundingRectangle(void *it, _Out_ RECT *rect)'))

const made = [null]
CoInitializeEx(null, 0)
if (CoCreateInstance(guid('ff48dba4-60ef-4201-aa87-54103eef594e'), null, 1, guid('30cbe57d-d9d0-452a-ab13-7ac5ac4825ee'), made) < 0) process.exit(1)
const automation = made[0]

/** The rectangle of the password field the focus is in, null if it is elsewhere, undefined if there is no telling. In physical pixels. */
function find() {
  const element = [null], yes = [0], r = {}
  if (focusedElement(automation, element) < 0 || !element[0]) return undefined
  try {
    if (isPassword(element[0], yes) < 0) return undefined
    if (!yes[0] && said === 'null') return null
    if (rectangle(element[0], r) < 0) return undefined
    const field = { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top }
    // A page that shows the password makes it a plain field in the same place.
    return yes[0] || (field.w && JSON.stringify(field) === said) ? field : null
  } finally { release(element[0]) }
}

let said = 'null', input = 0, front = 0, looks = 0
setInterval(() => {
  const info = { cbSize: koffi.sizeof('LASTINPUTINFO'), dwTime: 0 }
  GetLastInputInfo(info)
  const window = GetForegroundWindow()
  if (info.dwTime !== input || window !== front) { input = info.dwTime; front = window; looks = 0 }
  if (!due(looks++)) return
  const field = find()
  if (field === undefined) return
  const text = JSON.stringify(field)
  if (text === said) return
  said = text
  process.parentPort.postMessage(field)
}, EVERY)
