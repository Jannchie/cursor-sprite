<script setup>
import { RButton, RColorField, RDropzone, RSlider, RSwitch } from '@roku-ui/vue'
import { computed, onMounted, reactive, ref, shallowReactive, watch } from 'vue'
import { another, breedOf, colorOf, COLORS, keysOf, kimera, MOST, ORIGINAL } from '../../desktop/shared/cat.js'
import PROMPT from '../../docs/cat-prompt.txt?raw'
import { portraits } from './portrait.js'
import { lang, T } from './words.js'

const REPO = 'https://github.com/Jannchie/cursor-sprite'
const readme = lang === 'en' ? `${REPO}#web-page` : `${REPO}/blob/main/README.${lang}.md`
const CODE = '<script src="kitty.js"><\/script>\n<script>\n  StickerCat.start({ size: 200 })\n<\/script>'
document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang

const touch = matchMedia('(hover: none)').matches
const cats = reactive(Object.entries(T.names).map(([id, name]) => ({ id, name })))
const pictures = shallowReactive({})
/** The coat of every cat on the page. */
const cast = ref(['shorthair'])
const picked = ref(0)
const COLOURS = COLORS.map((c) => c || ORIGINAL)
const colour = computed({
  get: () => colorOf(cast.value[picked.value]) || ORIGINAL,
  set: (c) => { cast.value = cast.value.map((was, i) => (i === picked.value ? kimera(c) : was)) },
})
const members = computed(() => {
  const keys = keysOf(cast.value)
  return cast.value.map((coat, i) => ({ coat, key: keys[i], ...cats.find((c) => c.id === breedOf(coat)) }))
})
const size = ref(touch ? 150 : 260)
const footprints = ref(false)
const shy = ref(true)
const wrong = ref('')
const busy = ref(false)
let flock = null, x = innerWidth * 0.8, y = innerHeight * (touch ? 0.8 : 0.5)

const point = (clientX, clientY) => dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, pointerType: 'mouse' }))
addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY })
// The cats take no notice of a finger; here a tap stands in for the pointer.
addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') point(e.clientX, e.clientY) })

function start() {
  const Cat = window.StickerCat
  if (!Cat) return
  flock?.stop()
  flock = Cat.start({ coats: [...cast.value], count: cast.value.length, size: size.value, footprints: footprints.value, shy: shy.value, force: touch })
  point(x, y)
}
function add(id) {
  if (cast.value.length >= MOST) return
  picked.value = cast.value.length
  cast.value = [...cast.value, another(id, cast.value)]
}
function leave(i) {
  const left = cast.value.filter((_, k) => k !== i)
  if (i < picked.value || picked.value === left.length) picked.value--
  cast.value = left
}
/** Pictures of the coats that have none, if the file of the cat has come by now. */
const draw = () => Object.assign(pictures, portraits([...new Set([...cats.map((c) => c.id), ...cast.value])].filter((c) => window.StickerCat.clan[breedOf(c)] && !pictures[c])))
let later = 0, drawn = 0
watch(cast, (list, was) => {
  if (flock) flock.cast = [...list]
  clearTimeout(drawn)
  drawn = setTimeout(draw, list.length === was.length ? 150 : 0) // a colour may still be on the move
})
watch(size, () => { clearTimeout(later); later = setTimeout(start, 150) })
watch(footprints, (on) => { if (flock) flock.footprints = on })
watch(shy, (on) => { if (flock) flock.shy = on })

/** Put a picture on the canvas of its button. */
const vDraw = (canvas, { value }) => {
  if (!value || canvas.drawn === value) return
  canvas.width = value.width
  canvas.height = value.height
  canvas.getContext('2d').putImageData(value, 0, 0)
  canvas.drawn = value
}
async function take(files) {
  wrong.value = ''
  busy.value = true
  await new Promise((done) => setTimeout(done, 50)) // let the page say so: a recipe keeps the page busy for a second
  let again = false
  for (const f of files) {
    try {
      const id = await window.StickerCat.load(f)
      delete pictures[id] // it may have come before, looking otherwise
      if (!cats.some((c) => c.id === id)) cats.push({ id, name: window.StickerCat.clan[id].title })
      if (cast.value.includes(id)) again = true
      else add(id)
    } catch (e) { wrong.value += `${f.name}: ${e.message}\n` }
  }
  busy.value = false
  draw()
  if (again) start() // one that is there has come anew
}
// A file may be dropped anywhere, not only on the area for it.
addEventListener('dragover', (e) => e.preventDefault())
addEventListener('drop', (e) => { if (e.defaultPrevented) return; e.preventDefault(); if (e.dataTransfer.files.length) take([...e.dataTransfer.files]) })

const script = (src) => new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: no })))
onMounted(async () => {
  await script('/kitty.js')
  await window.StickerCat.ready
  start()
  draw()
  await script('/kitty-classic.js') // the black and white cats, in a file of their own
  await window.StickerCat.ready
  draw()
})
</script>

<template>
  <main class="page-one">
    <header class="first">
      <h1>Cursor Sprite</h1>
      <p class="lead">{{ T.lead }}<template v-if="touch"><br>{{ T.tap }}</template></p>
      <div class="links">
        <a class="btn btn--primary" :href="`${REPO}/releases/latest`">{{ T.get }}</a>
        <a class="btn" :href="REPO">GitHub</a>
      </div>
    </header>

    <h2>{{ T.web }}</h2>
    <pre class="code"><code>{{ CODE }}</code><RButton :copy="CODE" :label="T.copy" :copied-label="T.copied" size="sm" /></pre>
    <p class="more"><a class="btn" href="/kitty.js" download>kitty.js</a><a class="btn" :href="readme">{{ T.docs }}</a></p>

    <h2>{{ T.cats }}</h2>
    <div class="cats" role="group" :aria-label="T.cats">
      <div v-for="(c, i) in members" :key="c.key" class="member" :class="{ picked: i === picked }">
        <button class="cat" type="button" :aria-label="c.name" :aria-pressed="i === picked" @click="picked = i"><canvas v-draw="pictures[c.coat]" aria-hidden="true" /></button>
        <button v-if="cast.length > 1" class="leave" type="button" :aria-label="T.remove(c.name)" @click="leave(i)">
          <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
        </button>
      </div>
    </div>
    <div class="amounts">
      <template v-if="members[picked].id === 'kimera'">
        <span>{{ T.colour }}</span>
        <div class="colours">
          <button v-for="c in COLOURS" :key="c" class="colour" type="button" :aria-label="c" :aria-pressed="colour === c" :style="{ background: c }" @click="colour = c" />
          <RColorField v-model="colour" :label="T.colour" class="own-colour" />
        </div>
      </template>
      <span class="wide">{{ T.add }}</span>
      <div class="cats more-cats wide" role="group" :aria-label="T.add">
        <button v-for="c in cats" :key="c.id" class="cat" type="button" :aria-label="c.name" :disabled="!pictures[c.id] || cast.length >= MOST" @click="add(c.id)">
          <canvas v-draw="pictures[c.id]" aria-hidden="true" />
        </button>
      </div>
      <span>{{ T.size }}</span><div class="size"><RSlider v-model="size" :label="T.size" :min="80" :max="360" :step="10" /><span class="num">{{ size }}</span></div>
      <span>{{ T.footprints }}</span><RSwitch v-model="footprints" :label="T.footprints" />
      <span>{{ T.shy }}</span><div class="shy"><RSwitch v-model="shy" :label="T.shy" /><input type="password" autocomplete="off" :placeholder="T.tryShy" :aria-label="T.tryShy"></div>
    </div>

    <h2>{{ T.own }}</h2>
    <p>{{ T.how }}</p>
    <p class="more own"><RButton :copy="PROMPT" :copied-label="T.copied">{{ T.prompt }}</RButton><a class="btn" :href="`${REPO}/blob/main/docs/model-format.md`">{{ T.format }}</a></p>
    <RDropzone :label="T.load" accept=".json,.txt" multiple :disabled="busy" @files="take">{{ busy ? T.busy : T.load }}</RDropzone>
    <p v-if="wrong" class="wrong" role="alert">{{ wrong }}</p>
  </main>
</template>
