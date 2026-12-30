<script setup>
import {
  IconBook, IconCopy, IconCursorResizeDiagonal, IconDownload, IconEyeOff, IconFileText, IconFootprint, IconGithub, IconJson, IconMoon, IconPalette, IconPlus, IconSun, IconUpload, IconUsers, IconWand, IconX,
} from '@jannchie/icons/static'
import { JIcon } from '@jannchie/icons-vue/static'
import { RButton, RColorField, RDropzone, RSlider, RSwitch, useScheme } from '@roku-ui/vue'
import { computed, h, onMounted, reactive, ref, shallowReactive, watch } from 'vue'
import { another, breedOf, colorOf, COLORS, keysOf, kimera, MOST, ORIGINAL } from '../../desktop/shared/characters.js'
import PROMPT from '../../docs/character-prompt.txt?raw'
import { EXAMPLES } from './examples.js'
import { iconOfMove } from './icons.js'
import { PATHS } from './meta.js'
import { portraits } from './portrait.js'
import { lang, LANGS, speak, T } from './words.js'

const { mode, scheme } = useScheme()
const REPO = 'https://github.com/Jannchie/cursor-sprite'
const readme = computed(() => (['en', 'ko'].includes(lang.value) ? `${REPO}#web-page` : `${REPO}/blob/main/README.${lang.value}.md`))
const CODE = '<script src="cursor-sprite.js"><\/script>\n<script>\n  CursorSprite.start({ size: 200 })\n<\/script>'

const copyIcon = () => h(JIcon, { icon: IconCopy, size: 16 })

const touch = !import.meta.env.SSR && matchMedia('(hover: none)').matches
const cats = reactive(Object.keys(T.value.names).map((id) => ({ id })))
const nameOf = ({ id, title }) => T.value.names[id] || T.value.borrowed[id] || title
const pictures = shallowReactive({})
/** All there is to choose from: those that come with it, the examples, and what the visitor brought. */
const shelf = computed(() => {
  const own = cats.filter((c) => !EXAMPLES.some((e) => e.id === c.id)), n = Object.keys(T.value.names).length
  return [...own.slice(0, n), ...EXAMPLES, ...own.slice(n)]
})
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
const friends = ref(false)
const shy = ref(true)
const moves = ref([])
const nameOfMove = (m) => T.value.moves[m] || m
const wrong = ref(''), lost = ref('') // with a file of the visitor's, and in fetching an example
const busy = ref(false)
const fetching = ref('')
let flock = null
let x = 0, y = 0

const point = (clientX, clientY) => dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, pointerType: 'mouse' }))

function start() {
  const Cat = window.CursorSprite
  if (!Cat) return
  flock?.stop()
  flock = Cat.start({ coats: [...cast.value], count: cast.value.length, size: size.value, footprints: footprints.value, friends: friends.value, shy: shy.value, force: touch })
  moves.value = flock.moves
  point(x, y)
}
/** Put this one on the page in place of all others. */
function choose(id) {
  picked.value = 0
  if (cast.value.length !== 1 || breedOf(cast.value[0]) !== id) cast.value = [id]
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
/** Pictures of the coats that are to be seen and have none, if the file of the cat has come by now. */
const draw = () => Object.assign(pictures, portraits([...new Set([...shelf.value.filter((c) => !c.still).map((c) => c.id), ...(cast.value.length > 1 ? cast.value : [])])].filter((c) => window.CursorSprite.clan[breedOf(c)] && !pictures[c])))
let later = 0, drawn = 0
watch(cast, (list, was) => {
  if (flock) { flock.cast = [...list]; moves.value = flock.moves }
  clearTimeout(drawn)
  drawn = setTimeout(draw, list.length === was.length ? 150 : 0) // a colour may still be on the move
})
watch(size, () => { clearTimeout(later); later = setTimeout(start, 150) })
watch(footprints, (on) => { if (flock) flock.footprints = on })
watch(friends, (on) => { if (flock) flock.friends = on })
watch(shy, (on) => { if (flock) flock.shy = on })

/** Put a picture on the canvas of its button. */
const vDraw = (canvas, { value }) => {
  if (!value || canvas.drawn === value) return
  const { width: w, height: h } = value, whole = Object.assign(document.createElement('canvas'), { width: w, height: h })
  whole.getContext('2d').putImageData(value, 0, 0)
  const k = Math.min(1, Math.min(canvas.clientWidth / w, canvas.clientHeight / h) * devicePixelRatio) // left to the browser, thin lines break up
  canvas.width = Math.round(w * k)
  canvas.height = Math.round(h * k)
  const g = canvas.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(whole, 0, 0, canvas.width, canvas.height)
  canvas.drawn = value
}
/** Take in model files; the first takes the place of those on the page, unless it is to come `beside` them. */
async function take(files, beside = false) {
  wrong.value = ''
  busy.value = true
  await new Promise((done) => setTimeout(done, 50)) // let the page say so: a recipe keeps the page busy for a second
  let again = false, put = beside ? add : choose
  for (const f of files) {
    try {
      const id = await window.CursorSprite.load(f)
      delete pictures[id] // it may have come before, looking otherwise
      if (!cats.some((c) => c.id === id)) cats.push({ id, title: window.CursorSprite.clan[id].title, friends: window.CursorSprite.clan[id].friends })
      if (cast.value.includes(id)) again = true
      if (!again || put === choose) put(id)
      put = add
    } catch (e) { wrong.value += `${f.name}: ${e.message}\n` }
  }
  busy.value = false
  draw()
  if (again) start() // one that is there has come anew
}
/** Put one from the shelf on the page; the file of an example is only fetched for that. */
async function pick({ id, file }, beside = false) {
  if (cats.some((c) => c.id === id)) return beside ? add(id) : choose(id)
  fetching.value = id
  lost.value = ''
  try {
    const r = await fetch(file)
    if (!r.ok) throw new Error(r.status)
    await take([new File([await r.blob()], `${id}.json`)], beside)
  } catch (e) { lost.value = `${id}.json: ${e.message}` }
  fetching.value = ''
}
const here = (c) => members.value.some((m) => m.id === c.id)
const blocked = (c) => busy.value || !!fetching.value || (!c.still && !pictures[c.id])
const source = computed(() => EXAMPLES.find((e) => e.id === members.value[picked.value].id))

const script = (src) => new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: no })))
onMounted(async () => {
  x = innerWidth * (touch ? 0.6 : 0.72)
  y = innerHeight * (touch ? 0.8 : 0.66)
  addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY })
  // The cats take no notice of a finger; here a tap stands in for the pointer.
  addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') point(e.clientX, e.clientY) })
  // A file may be dropped anywhere, not only on the area for it.
  addEventListener('dragover', (e) => e.preventDefault())
  addEventListener('drop', (e) => { if (e.defaultPrevented) return; e.preventDefault(); if (e.dataTransfer.files.length) take([...e.dataTransfer.files]) })
  await script('/cursor-sprite.js')
  await window.CursorSprite.ready
  start()
  draw()
  await script('/cursor-sprite-classic.js') // the black and white cats, in a file of their own
  await window.CursorSprite.ready
  draw()
})
</script>

<template>
  <main class="page-one">
    <header class="first">
      <div class="bar">
        <nav class="langs" aria-label="Language">
          <a v-for="(name, l) in LANGS" :key="l" :href="PATHS[l]" :lang="l" :hreflang="l" :aria-current="lang === l ? 'page' : null" @click.exact.prevent="speak(l)">{{ name }}</a>
        </nav>
        <button class="scheme" type="button" :aria-label="T.dark" :aria-pressed="scheme === 'dark'" @click="mode = scheme === 'dark' ? 'light' : 'dark'">
          <JIcon :icon="scheme === 'dark' ? IconSun : IconMoon" :size="20" />
        </button>
        <a class="scheme" :href="REPO" aria-label="GitHub" title="GitHub"><JIcon :icon="IconGithub" :size="20" /></a>
      </div>
      <h1><span>Cursor Sprite</span><svg aria-hidden="true"><text y=".8em">Cursor Sprite</text></svg></h1>
      <p class="lead">{{ T.lead }}</p>
      <div class="links">
        <a class="btn btn--primary" :href="`${REPO}/releases/latest`"><JIcon :icon="IconDownload" :size="20" />{{ T.get }}</a>
        <a class="btn" :href="REPO"><JIcon :icon="IconGithub" :size="20" />GitHub</a>
      </div>
      <p v-if="touch" class="play">{{ T.tap }}</p>
    </header>

    <section class="wide" id="characters">
      <h2>{{ T.cats }}</h2>
      <ul class="shelf">
        <li v-for="c in shelf" :key="c.id" :class="{ on: here(c), busy: fetching === c.id }">
          <button class="cat" type="button" :aria-pressed="here(c)" :disabled="blocked(c)" @click="pick(c)">
            <span class="stand"><img v-if="c.still" :src="c.still" alt="" loading="lazy"><canvas v-else v-draw="pictures[c.id]" aria-hidden="true" /></span>
            <span class="name">{{ nameOf(c) }}</span>
          </button>
          <a v-if="c.by" class="by" :href="c.from">{{ c.by }}</a>
          <button class="plus" type="button" :title="T.add" :aria-label="`${T.add} ${nameOf(c)}`" :disabled="blocked(c) || cast.length >= MOST" @click="pick(c, true)">
            <JIcon :icon="IconPlus" :size="18" />
          </button>
        </li>
      </ul>
      <p v-if="lost" class="wrong" role="alert">{{ lost }}</p>
      <div v-if="cast.length > 1" class="cast" role="group" :aria-label="T.cast">
        <div v-for="(c, i) in members" :key="c.key" class="member" :class="{ picked: i === picked }">
          <button class="cat" type="button" :aria-label="nameOf(c)" :aria-pressed="i === picked" @click="picked = i"><canvas v-draw="pictures[c.coat]" aria-hidden="true" /></button>
          <button class="leave" type="button" :aria-label="T.remove(nameOf(c))" @click="leave(i)">
            <JIcon :icon="IconX" :size="18" />
          </button>
        </div>
      </div>
      <div v-if="moves.length" class="moves" role="group" :aria-label="T.actions">
        <button v-for="m in moves" :key="m" class="btn btn--sm" type="button" @click="flock?.play(m)"><JIcon :icon="iconOfMove(m)" :size="16" />{{ nameOfMove(m) }}</button>
      </div>
      <div class="settings">
        <div v-if="members[picked].id === 'hachiware-kimera'"><span class="what"><JIcon :icon="IconPalette" :size="20" />{{ T.colour }}</span><span class="colours" role="group" :aria-label="T.colour">
          <button v-for="c in COLOURS" :key="c" class="colour" type="button" :aria-label="c" :aria-pressed="colour === c" :style="{ background: c }" @click="colour = c" />
          <RColorField v-model="colour" :label="T.colour" class="own-colour" />
        </span></div>
        <div v-if="source"><span class="what"><JIcon :icon="IconJson" :size="20" />{{ T.file }}</span><a class="btn btn--sm" :href="source.file" download><JIcon :icon="IconDownload" :size="16" />{{ T.download }} {{ source.id }}.json</a></div>
        <div v-if="members.some((m) => m.friends)"><span class="what"><JIcon :icon="IconUsers" :size="20" />{{ T.friends }}</span><RSwitch v-model="friends" :label="T.friends" /></div>
        <div><span class="what"><JIcon :icon="IconCursorResizeDiagonal" :size="20" />{{ T.size }}</span><span class="size"><RSlider v-model="size" :label="T.size" :min="80" :max="360" :step="10" /><span class="num">{{ size }}</span></span></div>
        <div><span class="what"><JIcon :icon="IconFootprint" :size="20" />{{ T.footprints }}</span><RSwitch v-model="footprints" :label="T.footprints" /></div>
        <div><span class="what"><JIcon :icon="IconEyeOff" :size="20" />{{ T.shy }}</span><span class="shy"><input type="password" autocomplete="off" :placeholder="T.tryShy" :aria-label="T.tryShy"><RSwitch v-model="shy" :label="T.shy" /></span></div>
      </div>
    </section>

    <section id="own">
      <h2>{{ T.own }}</h2>
      <div>
        <ol class="steps">
          <li><RButton :icon="copyIcon" :copy="PROMPT" :copied-label="T.copied">{{ T.prompt }}</RButton></li>
          <li><p>{{ T.step }}</p></li>
          <li><RDropzone :label="T.load" accept=".json,.txt" multiple :disabled="busy" @files="(files) => take(files)"><JIcon :icon="IconUpload" :size="20" />{{ busy ? T.busy : T.load }}</RDropzone></li>
        </ol>
        <p v-if="wrong" class="wrong" role="alert">{{ wrong }}</p>
        <p class="note">{{ T.other }}</p>
        <p class="more"><a class="btn" :href="`${REPO}/blob/main/.claude/skills/make-character-model/SKILL.md`"><JIcon :icon="IconWand" :size="18" />make-character-model</a><a class="btn" :href="`${REPO}/blob/main/docs/model-format.md`"><JIcon :icon="IconFileText" :size="18" />{{ T.format }}</a></p>
      </div>
    </section>

    <section>
      <h2>{{ T.web }}</h2>
      <div>
        <pre class="code"><code>{{ CODE }}</code><RButton :icon="copyIcon" :copy="CODE" :label="T.copy" :copied-label="T.copied" size="sm" /></pre>
        <p class="more"><a class="btn" href="/cursor-sprite.js" download><JIcon :icon="IconDownload" :size="18" />{{ T.download }} cursor-sprite.js</a><a class="btn" :href="readme"><JIcon :icon="IconBook" :size="18" />{{ T.docs }}</a></p>
      </div>
    </section>
  </main>
</template>
