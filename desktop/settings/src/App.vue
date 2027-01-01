<script setup lang="ts">
import { RButton, RColorField, RConfirmHost, RSelect, RSlider, RSwitch, useConfirm, useScheme, vTooltip } from '@roku-ui/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { another, breedOf, colorOf, COLORS, DEFAULTS, keysOf, kimera, LIMITS, MOST, ORIGINAL, ownName, WITH_FRIENDS } from '../../shared/characters.js'
import { LANGS } from '../../shared/words.js'
import icon from '../../icon.png'
import { type Cat, desktop, type Lang, type Look, type Model, type State } from './desktop'
import { lang, names, T } from './lang'
import ImportModel from './ImportModel.vue'
import LookCard from './LookCard.vue'
import { owned, unusable } from './preview'

const { scheme } = useScheme()
const state = ref<State>()
watch(() => state.value?.lang, (l) => { if (l) lang.value = l })

const builtIn: Look[] = ['shorthair', 'hachiware-kimera', 'penguin', 'slime', 'white', 'black', 'tuxedo']
/** 能添加的 */
const looks = computed<{ id: Look; name: string; model?: Model }[]>(() => [
  ...builtIn.map(id => ({ id, name: names.value[id] })),
  ...state.value!.models.map(model => ({ id: `own:${model.name}` as const, name: model.shipped ? names.value[model.name] : owned[model.name]?.title ?? model.name, model })),
])
const broken = (model?: Model) => !!model && unusable.has(model.name)

/** 桌面上的每一只 */
const cast = computed(() => {
  const { cats } = state.value!.cat, keys = keysOf(cats)
  return cats.map((look, i) => {
    const kind = looks.value.find(l => breedOf(l.id) === breedOf(look))
    return { look, name: kind?.name ?? breedOf(look), model: kind?.model, key: `${keys[i]} ${kind?.model?.stamp ?? ''}` }
  })
})
const full = computed(() => cast.value.length >= MOST)
const picked = ref(0)
const chosen = computed(() => cast.value[picked.value])
// 新来的排在最后，直接选中；少了就退到还在的
watch(() => cast.value.length, (now, before = now) => { picked.value = now > before ? now - 1 : Math.min(picked.value, now - 1) })

function add(look: Look) {
  const { cats } = state.value!.cat
  setCat({ cats: [...cats, another(look, cats) as Look] })
}
function leave(i: number) {
  if (i < picked.value) picked.value--
  setCat({ cats: state.value!.cat.cats.filter((_, k) => k !== i) })
}

const importing = ref(false)
/** 选中的那只如果来自模型文件，它的作者和许可；网址太长，只留在悬停提示里 */
const credit = computed(() => {
  const by = chosen.value.model?.shipped ?? owned[ownName(chosen.value.look)]
  const ours = by?.author === 'Cursor Sprite' // 自己做的不用署名
  const full = by ? [!ours && by.author, by.license !== 'See README.md' && by.license].filter(Boolean).join(', ') : ''
  return { full, short: full.replace(/,?\s*https?:\/\/[^\s;,]+/g, '') }
})
/** 改自别人模型的内置角色，许可要求署名 */
const adapted = computed(() => ['white', 'black', 'tuxedo'].includes(chosen.value.look))
async function remove(name: string, title: string) {
  if (await useConfirm().confirm({ title: T.value.removeAsk(title), message: (unusable.has(name) ? T.value.unusable : '') + T.value.removeNote, confirmLabel: T.value.delete, danger: true })) desktop.removeModel(name)
}

/** 先在页面上改，主进程随后送回来的是同样的值 */
function setCat(patch: Partial<Cat>) {
  Object.assign(state.value!.cat, patch)
  desktop.setCat(patch)
}
const color = computed({
  get: () => colorOf(chosen.value.look) || ORIGINAL,
  set: v => setCat({ cats: state.value!.cat.cats.map((c, i) => (i === picked.value ? kimera(v) as Look : c)) }),
})
const field = <K extends keyof Cat>(key: K) => computed<Cat[K]>({
  get: () => state.value!.cat[key],
  set: v => setCat({ [key]: v } as Partial<Cat>),
})
const size = field('size')
const sleepAfter = field('sleepAfter')
const dizzyAfter = field('dizzyAfter')

const footprints = field('footprints')
const shy = field('shy')
const friends = field('friends')
/** 桌面上有谁带着跟班 */
const bringing = computed(() => cast.value.some(c => (c.model?.shipped ? WITH_FRIENDS.includes(c.model.name) : c.model && owned[c.model.name]?.friends)))
const language = field('language')
const languages = computed(() => [{ value: '' as const, label: T.value.system }, ...Object.entries(LANGS).map(([value, label]) => ({ value: value as Lang, label }))])

const seconds = (v: number) => (v === 0 ? T.value.never : v % 60 ? T.value.seconds(v) : T.value.minutes(v / 60))
/** 常用的几个值，加上现在的值；0（从不）排最后 */
const choices = (values: number[], now: number, label: (v: number) => string) =>
  [...new Set([...values, now])].sort((a, b) => (a || Infinity) - (b || Infinity)).map(value => ({ value, label: label(value) }))
const sleeps = computed(() => choices([10, 20, 60, 300, 0], sleepAfter.value, seconds))
const circles = computed(() => choices([1, 2, 3, 5, 10, 0], dizzyAfter.value, v => (v ? T.value.circles(v) : T.value.never)))

const paused = computed({ get: () => state.value!.paused, set: on => desktop.setPaused(on) })
const autostart = computed({ get: () => state.value!.autostart, set: on => desktop.setAutostart(on) })

const updateNote = computed(() => {
  const u = state.value!.update
  if (u.state === 'latest') return T.value.latest
  if (u.state === 'downloading') return `${T.value.downloading(u.version)} ${u.percent}%`
  if (u.state === 'ready') return T.value.downloaded(u.version)
  if (u.state === 'error') return T.value.failed(u.message)
  return ''
})

/** token 是 oklch 的，窗口按钮只认 #rrggbb：画一个点读回来 */
function hex(color: string) {
  const g = new OffscreenCanvas(1, 1).getContext('2d')!
  g.fillStyle = color
  g.fillRect(0, 0, 1, 1)
  return `#${[...g.getImageData(0, 0, 1, 1).data.slice(0, 3)].map(v => v.toString(16).padStart(2, '0')).join('')}`
}

onMounted(async () => {
  desktop.onState((next) => { state.value = next })
  state.value = await desktop.state()
  // 主进程收到第一次配色才显示窗口，不会闪一下白
  watch(scheme, () => {
    const style = getComputedStyle(document.documentElement)
    desktop.paint({ symbol: hex(style.getPropertyValue('--text-2')), background: hex(style.getPropertyValue('--bg')) })
  }, { immediate: true, flush: 'post' })
})
</script>

<template>
  <header class="title-bar">
    <img :src="icon" alt="" width="20" height="20">
    Cursor Sprite
  </header>
  <main v-if="state" class="scroll">
    <section class="section">
      <div class="section-head mb-2">
        <h2 class="section-title">{{ T.here }}</h2>
        <span class="num text-text-3 text-xs">{{ cast.length }} / {{ MOST }}</span>
      </div>
      <div class="panel grid grid-cols-7 gap-1 p-2" role="group" :aria-label="T.here">
        <LookCard
          v-for="(c, i) in cast" :key="c.key" :look="c.look" :name="c.name" :model="c.model" :chosen="i === picked"
          :drop="cast.length > 1 ? { label: T.drop(c.name), icon: 'i-jannchie-x' } : undefined" @pick="picked = i" @drop="leave(i)"
        />
      </div>
      <div class="mt-3 h-8 flex items-center gap-1">
        <p class="min-w-0 truncate">
          {{ chosen.name }}
          <span v-if="adapted" class="text-text-3 ml-2 text-xs">{{ T.basedOn }} <a class="hover:underline" href="#" @click.prevent="desktop.openLink('model')">Cute Little Kitty</a>, Diskette96, <a class="hover:underline" href="#" @click.prevent="desktop.openLink('license')">CC BY 4.0</a></span>
          <span v-else-if="credit.short" class="text-text-3 ml-2 text-xs" v-tooltip="credit.full">{{ credit.short }}</span>
        </p>
        <div v-if="breedOf(chosen.look) === 'hachiware-kimera'" class="ml-auto flex items-center gap-1" role="group" :aria-label="T.colour">
          <button
            v-for="(c, i) in COLORS" :key="c" type="button" class="tint" :aria-label="T.colours[i]" :aria-pressed="colorOf(chosen.look) === c"
            @click="color = c"
          >
            <span :style="{ background: c || ORIGINAL }" />
          </button>
          <RColorField v-model="color" :label="T.otherColour" class="ml-2 w-32" />
        </div>
      </div>
    </section>

    <section class="section">
      <div class="section-head mb-2">
        <h2 class="section-title">{{ T.add }}</h2>
        <RButton icon="i-jannchie-import" size="sm" @click="importing = true">{{ T.import }}</RButton>
      </div>
      <div class="panel grid grid-cols-7 gap-1 p-2" role="group" :aria-label="T.add">
        <LookCard
          v-for="l in looks" :key="l.id + (l.model?.stamp ?? '')" :look="l.id" :name="l.name" :model="l.model" :disabled="full || broken(l.model)"
          :drop="l.model && !l.model.shipped ? { label: T.remove(l.name), icon: 'i-jannchie-trash' } : undefined" @pick="add(l.id)" @drop="remove(l.model!.name, l.name)"
        />
      </div>
    </section>

    <section class="section">
      <h2 class="section-title mb-2">{{ T.behaviour }}</h2>
      <div class="panel px-4 py-1">
        <div v-if="bringing" class="form-row">
          <span class="i-jannchie-users row-icon" aria-hidden="true" />
          <p class="form-row__label">{{ T.friends }}</p>
          <RSwitch v-model="friends" :label="T.friends" />
        </div>
        <div class="form-row">
          <span class="i-jannchie-cursor-resize-diagonal row-icon" aria-hidden="true" />
          <p class="form-row__label">{{ T.size }}</p>
          <div class="form-row__control w-72 flex items-center gap-3">
            <RSlider v-model="size" class="flex-1" :label="T.size" :min="LIMITS.size[0]" :max="LIMITS.size[1]" :step="10" :reset-to="DEFAULTS.size" :format="T.pixels" />
            <span class="num w-10 text-right">{{ size }}</span>
          </div>
        </div>
        <div class="form-row">
          <span class="i-jannchie-bed row-icon" aria-hidden="true" />
          <p class="form-row__label">{{ T.sleep }}</p>
          <div class="form-row__control">
            <RSelect v-model="sleepAfter" :options="sleeps" :label="T.sleep" />
          </div>
        </div>
        <div class="form-row">
          <span class="i-jannchie-tornado row-icon" aria-hidden="true" />
          <p class="form-row__label">{{ T.dizzy }}</p>
          <div class="form-row__control">
            <RSelect v-model="dizzyAfter" :options="circles" :label="T.dizzy" />
          </div>
        </div>
        <div class="form-row">
          <span class="i-jannchie-footprint row-icon" aria-hidden="true" />
          <p class="form-row__label">{{ T.footprints }}</p>
          <RSwitch v-model="footprints" :label="T.footprints" />
        </div>
        <div class="form-row">
          <span class="i-jannchie-eye-off row-icon" aria-hidden="true" />
          <div class="form-row__text">
            <p class="form-row__label">{{ T.shy }}</p>
            <p class="form-row__hint">{{ T.shyNote }}</p>
          </div>
          <RSwitch v-model="shy" :label="T.shy" />
        </div>
        <div class="form-row">
          <span class="i-jannchie-pause row-icon" aria-hidden="true" />
          <p class="form-row__label">{{ T.pause }}</p>
          <RSwitch v-model="paused" :label="T.pause" />
        </div>
      </div>
    </section>

    <section class="section">
      <h2 class="section-title mb-2">{{ T.app }}</h2>
      <div class="panel px-4 py-1">
        <div class="form-row">
          <span class="i-jannchie-languages row-icon" aria-hidden="true" />
          <p class="form-row__label">{{ T.language }}</p>
          <div class="form-row__control">
            <RSelect v-model="language" :options="languages" :label="T.language" />
          </div>
        </div>
        <div class="form-row">
          <span class="i-jannchie-power row-icon" aria-hidden="true" />
          <p class="form-row__label">{{ T.autostart }}</p>
          <RSwitch v-model="autostart" :label="T.autostart" :disabled="!state.packaged" />
        </div>
        <div class="form-row">
          <span class="i-jannchie-info row-icon" aria-hidden="true" />
          <div class="form-row__text">
            <p class="form-row__label">{{ T.version }} <span class="num">{{ state.version }}</span></p>
            <p v-if="updateNote" class="form-row__hint num" role="status">{{ updateNote }}</p>
          </div>
          <RButton v-if="state.update.state === 'ready'" icon="i-jannchie-rotate" variant="primary" @click="desktop.installUpdate()">{{ T.restart }}</RButton>
          <RButton
            v-else icon="i-jannchie-refresh" :loading="state.update.state === 'checking' || state.update.state === 'downloading'"
            :disabled="state.update.state === 'off'" @click="desktop.checkUpdate()"
          >
            {{ T.check }}
          </RButton>
        </div>
        <div class="form-row">
          <span class="i-jannchie-github row-icon" aria-hidden="true" />
          <p class="form-row__label">GitHub</p>
          <RButton icon="i-jannchie-external-link" label="GitHub" @click="desktop.openLink('repo')" />
        </div>
      </div>
    </section>
  </main>
  <ImportModel v-model:open="importing" />
  <RConfirmHost :confirm-label="T.ok" :cancel-label="T.cancel" />
</template>
