// The little that is asked of macOS itself. None of it needs a permission from the user.
import koffi from 'koffi'

const AppKit = koffi.load('/System/Library/Frameworks/AppKit.framework/AppKit')
const Carbon = koffi.load('/System/Library/Frameworks/Carbon.framework/Carbon')
const Graphics = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics')
const System = koffi.load('/usr/lib/libSystem.B.dylib')
const objc = koffi.load('/usr/lib/libobjc.A.dylib')

const classOf = objc.func('void *objc_getClass(const char *name)')
const named = objc.func('void *sel_registerName(const char *name)')
/** A method of an object or a class, as a function that takes it first. */
function method(name, result = 'void *', takes = []) {
  const send = objc.func('objc_msgSend', result, ['void *', 'void *', ...takes]), selector = named(name)
  return (it, ...rest) => send(it, selector, ...rest)
}

const NSEvent = classOf('NSEvent')
const pressed = method('pressedMouseButtons', 'uint64')
/** Those down now; the bits are left, right and middle, as in MouseEvent.buttons. */
export const buttonsDown = () => Number(pressed(NSEvent)) & 7

const counter = Graphics.func('uint32_t CGEventSourceCounterForEventType(int state, uint32_t type)')
const flags = Graphics.func('uint64_t CGEventSourceFlagsState(int state)')
const DOWN = [[1, 1], [2, 3], [4, 25]] // bit of the button, type of the event: left, right, any other
const counts = DOWN.map(([, type]) => counter(0, type))
/** Those pressed since this was last asked, however short. */
export function buttonsTapped() {
  let tapped = 0
  for (const [i, [bit, type]] of DOWN.entries()) {
    const n = counter(0, type)
    if (n !== counts[i]) tapped |= bit
    counts[i] = n
  }
  return tapped
}
export const ctrlDown = () => (Number(flags(0)) & 0x40000) !== 0

/** Whether some field has the keyboard to itself, as password fields do. Not which one, nor where. */
export const secretTyped = Carbon.func('bool IsSecureEventInputEnabled()')

const pointValue = Graphics.func('int64_t CGEventGetIntegerValueField(void *event, uint32_t field)')
const SCROLLED = 22, UP_DOWN = 96 // the turn in pixels, positive is away from the hand

/**
 * Hear of the wheel wherever the pointer is. Returns a function that gives the turn since it was last called. The events come in
 * only while that runs, so this is for a process that has no AppKit loop of its own.
 */
export function hearWheel() {
  const app = method('sharedApplication')(classOf('NSApplication'))
  method('setActivationPolicy:', 'bool', ['long'])(app, 1) // no icon in the Dock
  method('finishLaunching', 'void')(app)

  let sum = 0
  const cgEvent = method('CGEvent')
  // An Objective-C block by hand: one that is global, so nobody copies or frees it.
  const Handler = koffi.proto('void WheelHandler(void *block, void *event)')
  const Block = koffi.struct('WheelBlock', { isa: 'void *', flags: 'int', reserved: 'int', invoke: 'void *', descriptor: 'void *' })
  const invoke = koffi.register((_, event) => { sum += Number(pointValue(cgEvent(event), UP_DOWN)) }, koffi.pointer(Handler))
  const descriptor = koffi.alloc('uint64', 2), block = koffi.alloc(Block, 1)
  koffi.encode(descriptor, 'uint64', [0, koffi.sizeof(Block)], 2)
  koffi.encode(block, Block, { isa: System.symbol('_NSConcreteGlobalBlock'), flags: 1 << 28, reserved: 0, invoke, descriptor })
  if (!method('addGlobalMonitorForEventsMatchingMask:handler:', 'void *', ['uint64', 'void *'])(NSEvent, 1 << SCROLLED, block)) throw new Error('macOS gives no wheel events')

  const next = method('nextEventMatchingMask:untilDate:inMode:dequeue:', 'void *', ['uint64', 'void *', 'void *', 'bool'])
  const pass = method('sendEvent:', 'void', ['void *'])
  const mode = koffi.decode(AppKit.symbol('NSDefaultRunLoopMode'), 'void *')
  const push = objc.func('void *objc_autoreleasePoolPush()'), pop = objc.func('void objc_autoreleasePoolPop(void *pool)')
  return () => {
    const pool = push()
    try {
      for (let event; (event = next(app, 0xffffffffffffffffn, null, mode, true)); ) pass(app, event)
    } finally { pop(pool) }
    const turn = sum
    sum = 0
    return turn
  }
}
