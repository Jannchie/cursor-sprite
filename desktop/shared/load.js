// The engine files, for both pages. They lie in ui/, wherever the page itself is.
const loaded = {}

/** The CursorSprite of a file. Each file defines the same global, so it is taken at once. */
export const load = (name) => (loaded[name] ??= new Promise((ok, fail) => {
  const script = document.createElement('script')
  script.src = `../ui/${name}`
  script.onload = () => { const it = window.CursorSprite; it.ready.then(() => ok(it)) }
  script.onerror = fail
  document.head.append(script)
}))
