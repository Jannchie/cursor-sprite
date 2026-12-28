<script setup>
import { RButton, RColorField, RDropzone, RSlider } from '@roku-ui/vue'
import { onMounted, reactive, ref, shallowReactive, watch } from 'vue'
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
const chosen = ref(['shorthair'])
const BLUE = '#6f9fc0', COLOURS = [BLUE, '#f0563a', '#7fb82e', '#fdbb1e', '#2ea3e6']
const colour = ref(BLUE)
const size = ref(touch ? 150 : 260)
const wrong = ref('')
const busy = ref(false)
let flock = null, x = innerWidth * 0.8, y = innerHeight * (touch ? 0.8 : 0.5)

const point = (clientX, clientY) => dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, pointerType: 'mouse' }))
addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY })
// The cats take no notice of a finger; here a tap stands in for the pointer.
addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') point(e.clientX, e.clientY) })

/** Kimera's own blue is the plain coat; any other colour goes into the name. */
const coat = (id) => (id === 'kimera' && colour.value && colour.value !== BLUE ? id + colour.value : id)

function start() {
  const Cat = window.StickerCat
  if (!Cat) return
  flock?.stop()
  flock = Cat.start({ coats: chosen.value.filter((c) => Cat.clan[c]).map(coat), count: chosen.value.length, size: size.value, force: touch })
  point(x, y)
}
function toggle(id) {
  const has = chosen.value.includes(id)
  if (has && chosen.value.length === 1) return
  chosen.value = has ? chosen.value.filter((c) => c !== id) : [...chosen.value, id]
  start()
}
let later = 0, drawn = 0
watch(colour, () => {
  for (const c of flock?.cats || [flock]) if (c?.coat?.startsWith('kimera')) c.coat = coat('kimera')
  clearTimeout(drawn)
  drawn = setTimeout(() => Object.assign(pictures, portraits([coat('kimera')])), 150)
})
watch(size, () => { clearTimeout(later); later = setTimeout(start, 150) })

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
  for (const f of files) {
    try {
      const id = await window.StickerCat.load(f)
      Object.assign(pictures, portraits([id]))
      if (!cats.some((c) => c.id === id)) cats.push({ id, name: window.StickerCat.clan[id].title })
      if (!chosen.value.includes(id)) chosen.value = [id, ...chosen.value]
    } catch (e) { wrong.value += `${f.name}: ${e.message}\n` }
  }
  busy.value = false
  start()
}
// A file may be dropped anywhere, not only on the area for it.
addEventListener('dragover', (e) => e.preventDefault())
addEventListener('drop', (e) => { if (e.defaultPrevented) return; e.preventDefault(); if (e.dataTransfer.files.length) take([...e.dataTransfer.files]) })

const script = (src) => new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: no })))
onMounted(async () => {
  await script('/kitty.js')
  await window.StickerCat.ready
  start()
  Object.assign(pictures, portraits(['shorthair', coat('kimera')]))
  await script('/kitty-classic.js') // the black and white cats, in a file of their own
  await window.StickerCat.ready
  Object.assign(pictures, portraits(['black', 'white', 'tuxedo']))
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
      <button v-for="c in cats" :key="c.id" class="cat" type="button" :aria-label="c.name" :aria-pressed="chosen.includes(c.id)" @click="toggle(c.id)">
        <canvas v-draw="pictures[c.id]" aria-hidden="true" />
      </button>
    </div>
    <div class="amounts">
      <template v-if="chosen.includes('kimera')">
        <span>{{ T.colour }}</span>
        <div class="colours">
          <button v-for="c in COLOURS" :key="c" class="colour" type="button" :aria-label="c" :aria-pressed="colour === c" :style="{ background: c }" @click="colour = c" />
          <RColorField v-model="colour" :label="T.colour" class="own-colour" />
        </div>
      </template>
      <span>{{ T.size }}</span><div class="size"><RSlider v-model="size" :label="T.size" :min="80" :max="360" :step="10" /><span class="num">{{ size }}</span></div>
    </div>

    <h2>{{ T.own }}</h2>
    <p>{{ T.how }}</p>
    <p class="more own"><RButton :copy="PROMPT" :copied-label="T.copied">{{ T.prompt }}</RButton><a class="btn" :href="`${REPO}/blob/main/docs/model-format.md`">{{ T.format }}</a></p>
    <RDropzone :label="T.load" accept=".json,.txt" multiple :disabled="busy" @files="take">{{ busy ? T.busy : T.load }}</RDropzone>
    <p v-if="wrong" class="wrong" role="alert">{{ wrong }}</p>
  </main>
</template>
