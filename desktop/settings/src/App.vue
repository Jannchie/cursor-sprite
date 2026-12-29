<script setup lang="ts">
import { RButton, RColorField, RConfirmHost, RSelect, RSlider, RSwitch, useConfirm, useScheme } from '@roku-ui/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { another, breedOf, colorOf, COLORS, DEFAULTS, keysOf, kimera, LIMITS, MOST, ORIGINAL, ownName } from '../../shared/characters.js'
import icon from '../../icon.png'
import { type Cat, desktop, type Look, type Model, type State } from './desktop'
import ImportModel from './ImportModel.vue'
import LookCard from './LookCard.vue'
import { owned, unusable } from './preview'

const { scheme } = useScheme()
const state = ref<State>()

const builtIn: { id: Look; name: string; model?: Model }[] = [
  { id: 'shorthair', name: '美国短毛猫' },
  { id: 'hachiware-kimera', name: 'Hachiware Kimera' },
  { id: 'penguin', name: '企鹅' },
  { id: 'slime', name: '史莱姆' },
  { id: 'white', name: '白猫' },
  { id: 'black', name: '黑猫' },
  { id: 'tuxedo', name: '黑白猫' },
]
/** 能添加的 */
const looks = computed(() => [
  ...builtIn,
  ...state.value!.models.map(model => ({ id: `own:${model.name}` as const, name: owned[model.name]?.title ?? model.name, model })),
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
/** 选中的那只如果是导入的，它的作者和许可 */
const credit = computed(() => {
  const own = owned[ownName(chosen.value.look)]
  return own ? [own.author, own.license].filter(Boolean).join('，') : ''
})
async function remove(name: string, title: string) {
  if (await useConfirm().confirm({ title: `删除 ${title}？`, message: `${unusable.has(name) ? '这个模型已损坏，用不了。' : ''}模型文件会从这台电脑上删除，无法恢复。`, confirmLabel: '删除', danger: true })) desktop.removeModel(name)
}

/** 先在页面上改，主进程随后送回来的是同样的值 */
function setCat(patch: Partial<Cat>) {
  Object.assign(state.value!.cat, patch)
  desktop.setCat(patch)
}
const colorNames = ['原来的蓝', '红', '绿', '黄', '蓝']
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

const seconds = (v: number) => (v === 0 ? '从不' : v % 60 ? `${v} 秒` : `${v / 60} 分钟`)
/** 常用的几个值，加上现在的值；0（从不）排最后 */
const choices = (values: number[], now: number, label: (v: number) => string) =>
  [...new Set([...values, now])].sort((a, b) => (a || Infinity) - (b || Infinity)).map(value => ({ value, label: label(value) }))
const sleeps = computed(() => choices([10, 20, 60, 300, 0], sleepAfter.value, seconds))
const circles = computed(() => choices([1, 2, 3, 5, 10, 0], dizzyAfter.value, v => (v ? `${v} 圈` : '从不')))

const paused = computed({ get: () => state.value!.paused, set: on => desktop.setPaused(on) })
const autostart = computed({ get: () => state.value!.autostart, set: on => desktop.setAutostart(on) })

const updateNote = computed(() => {
  const u = state.value!.update
  if (u.state === 'latest') return '已是最新版本'
  if (u.state === 'downloading') return `正在下载 ${u.version}，${u.percent}%`
  if (u.state === 'ready') return `${u.version} 已下载`
  if (u.state === 'error') return `检查更新失败：${u.message}`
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
        <h2 class="section-title">桌面上</h2>
        <span class="num text-text-3 text-xs">{{ cast.length }} / {{ MOST }}</span>
      </div>
      <div class="panel grid grid-cols-7 gap-1 p-2" role="group" aria-label="桌面上">
        <LookCard
          v-for="(c, i) in cast" :key="c.key" :look="c.look" :name="c.name" :model="c.model" :chosen="i === picked"
          :drop="cast.length > 1 ? { label: `移除 ${c.name}`, icon: 'i-jannchie-x' } : undefined" @pick="picked = i" @drop="leave(i)"
        />
      </div>
      <div class="mt-3 h-8 flex items-center gap-1">
        <p class="min-w-0 truncate">{{ chosen.name }}<span class="text-text-3 ml-2 text-xs">{{ credit }}</span></p>
        <div v-if="breedOf(chosen.look) === 'hachiware-kimera'" class="ml-auto flex items-center gap-1" role="group" aria-label="颜色">
          <button
            v-for="(c, i) in COLORS" :key="c" type="button" class="tint" :aria-label="colorNames[i]" :aria-pressed="colorOf(chosen.look) === c"
            @click="color = c"
          >
            <span :style="{ background: c || ORIGINAL }" />
          </button>
          <RColorField v-model="color" label="其他颜色" class="ml-2 w-32" />
        </div>
      </div>
    </section>

    <section class="section">
      <div class="section-head mb-2">
        <h2 class="section-title">添加</h2>
        <RButton icon="i-jannchie-import" size="sm" @click="importing = true">导入</RButton>
      </div>
      <div class="panel grid grid-cols-7 gap-1 p-2" role="group" aria-label="添加">
        <LookCard
          v-for="l in looks" :key="l.id + (l.model?.stamp ?? '')" :look="l.id" :name="l.name" :model="l.model" :disabled="full || broken(l.model)"
          :drop="l.model && { label: `删除 ${l.name}`, icon: 'i-jannchie-trash' }" @pick="add(l.id)" @drop="remove(l.model!.name, l.name)"
        />
      </div>
      <p class="text-text-3 mt-2 text-xs">
        白猫、黑猫、黑白猫改自 Diskette96 的 <a class="text-link" href="#" @click.prevent="desktop.openLink('model')">Cute Little Kitty</a>（<a class="text-link" href="#" @click.prevent="desktop.openLink('license')">CC BY 4.0</a>）
      </p>
    </section>

    <section class="section">
      <h2 class="section-title mb-2">行为</h2>
      <div class="panel px-4 py-1">
        <div class="form-row">
          <p class="form-row__label">大小</p>
          <div class="form-row__control w-72 flex items-center gap-3">
            <RSlider v-model="size" class="flex-1" label="大小" :min="LIMITS.size[0]" :max="LIMITS.size[1]" :step="10" :reset-to="DEFAULTS.size" :format="v => `${v} 像素`" />
            <span class="num w-10 text-right">{{ size }}</span>
          </div>
        </div>
        <div class="form-row">
          <p class="form-row__label">指针静止多久后睡觉</p>
          <div class="form-row__control">
            <RSelect v-model="sleepAfter" :options="sleeps" label="指针静止多久后睡觉" />
          </div>
        </div>
        <div class="form-row">
          <p class="form-row__label">绕多少圈后头晕</p>
          <div class="form-row__control">
            <RSelect v-model="dizzyAfter" :options="circles" label="绕多少圈后头晕" />
          </div>
        </div>
        <div class="form-row">
          <p class="form-row__label">脚印</p>
          <RSwitch v-model="footprints" label="脚印" />
        </div>
        <div class="form-row">
          <div class="form-row__text">
            <p class="form-row__label">输入密码时背过身</p>
            <p class="form-row__hint">只判断焦点是否在密码框，不读取输入内容。开启后浏览器可能会多占一些资源</p>
          </div>
          <RSwitch v-model="shy" label="输入密码时背过身" />
        </div>
        <div class="form-row">
          <p class="form-row__label">暂停</p>
          <RSwitch v-model="paused" label="暂停" />
        </div>
      </div>
    </section>

    <section class="section">
      <h2 class="section-title mb-2">应用</h2>
      <div class="panel px-4 py-1">
        <div class="form-row">
          <p class="form-row__label">开机启动</p>
          <RSwitch v-model="autostart" label="开机启动" :disabled="!state.packaged" />
        </div>
        <div class="form-row">
          <div class="form-row__text">
            <p class="form-row__label">版本 <span class="num">{{ state.version }}</span></p>
            <p v-if="updateNote" class="form-row__hint num" role="status">{{ updateNote }}</p>
          </div>
          <RButton v-if="state.update.state === 'ready'" variant="primary" @click="desktop.installUpdate()">重启并更新</RButton>
          <RButton
            v-else :loading="state.update.state === 'checking' || state.update.state === 'downloading'"
            :disabled="!state.packaged" @click="desktop.checkUpdate()"
          >
            检查更新
          </RButton>
        </div>
      </div>
    </section>
  </main>
  <ImportModel v-model:open="importing" />
  <RConfirmHost confirm-label="确定" cancel-label="取消" />
</template>
