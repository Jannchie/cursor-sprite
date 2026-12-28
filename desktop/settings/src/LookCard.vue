<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { breedsOf } from '../../shared/cat.js'
import type { Look, Model } from './desktop'
import { portrait, preview, unusable } from './preview'

const props = defineProps<{ look: Look; color: string; name: string; chosen: boolean; model?: Model }>()
const host = ref<HTMLElement>()
const hovered = ref(false)
let stop = () => {}

onMounted(async () => {
  if (props.model) await portrait(host.value!, props.model).catch(() => { unusable.add(props.model!.name) })
  else stop = await preview(host.value!, props.look, () => props.color, () => hovered.value)
})
onBeforeUnmount(() => stop())
</script>

<template>
  <button type="button" class="look" role="radio" :aria-checked="chosen" :aria-label="name" @pointerenter="hovered = true" @pointerleave="hovered = false">
    <span v-if="model && unusable.has(model.name)" class="i-jannchie-alert-triangle text-text-3 text-2xl" aria-hidden="true" />
    <span v-else ref="host" :class="breedsOf(look).length > 1 ? 'look__crowd' : 'grid place-content-center'" class="h-30" aria-hidden="true" />
  </button>
</template>
