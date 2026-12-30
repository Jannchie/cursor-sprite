<script setup lang="ts">
import { vTooltip } from '@roku-ui/vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { breedOf } from '../../shared/characters.js'
import type { Breed, Look, Model } from './desktop'
import { portrait, preview, unusable } from './preview'

/** 附带的角色直接用图：现载入一只要卡一秒左右 */
const stills = import.meta.glob<string>('../../../site/src/stills/*.webp', { eager: true, import: 'default', query: '?url' })

/** drop 是右上角小按钮的名字和图标，没有就不显示 */
const props = defineProps<{ look: Look; name: string; model?: Model; chosen?: boolean; disabled?: boolean; drop?: { label: string; icon: string } }>()
defineEmits<{ pick: []; drop: [] }>()
const still = computed(() => props.model?.shipped && stills[`../../../site/src/stills/${props.model.name}.webp`])
const host = ref<HTMLElement>()
const hovered = ref(false)
let stop = () => {}, gone = false

onMounted(async () => {
  if (still.value) return
  if (props.model) return portrait(host.value!, props.model).catch(() => { unusable.add(props.model!.name) })
  stop = await preview(host.value!, breedOf(props.look) as Breed, () => props.look, () => hovered.value)
  if (gone) stop()
})
onBeforeUnmount(() => { gone = true; stop() })
</script>

<template>
  <div class="look" :class="{ 'look--chosen': chosen }" @pointerenter="hovered = true" @pointerleave="hovered = false">
    <button type="button" class="look__pick" :aria-label="name" v-tooltip="name" :aria-pressed="chosen" :disabled="disabled" @click="$emit('pick')">
      <span v-if="model && unusable.has(model.name)" class="i-jannchie-alert-triangle text-text-3 text-2xl" aria-hidden="true" />
      <img v-else-if="still" :src="still" alt="" class="max-h-21 max-w-full object-contain">
      <span v-else ref="host" class="h-30 grid place-content-center" aria-hidden="true" />
    </button>
    <button v-if="drop" type="button" class="look__drop" :aria-label="drop.label" v-tooltip="drop.label" @click="$emit('drop')">
      <span :class="drop.icon" class="text-xl" aria-hidden="true" />
    </button>
  </div>
</template>
