<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Look } from './desktop'
import { preview } from './preview'

const props = defineProps<{ look: Look; name: string; chosen: boolean }>()
const host = ref<HTMLElement>()
const hovered = ref(false)
let stop = () => {}

onMounted(async () => { stop = await preview(host.value!, props.look, () => hovered.value) })
onBeforeUnmount(() => stop())
</script>

<template>
  <button type="button" class="look" role="radio" :aria-checked="chosen" :aria-label="name" @pointerenter="hovered = true" @pointerleave="hovered = false">
    <span ref="host" :class="look === 'mixed' ? 'look__crowd' : 'grid place-content-center'" class="h-34" aria-hidden="true" />
  </button>
</template>
