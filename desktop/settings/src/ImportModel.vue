<script setup lang="ts">
import { RButton, RDialog, RDropzone } from '@roku-ui/vue'
import { ref, watch } from 'vue'
import prompt from '../../../docs/character-prompt.txt?raw'
import { T } from './lang'
import { importModel } from './preview'

const open = defineModel<boolean>('open', { required: true })
const problem = ref('')
const busy = ref(false)

watch(open, () => { problem.value = '' })

async function take(file: File) {
  problem.value = ''
  busy.value = true
  try {
    await importModel(file)
    open.value = false
  } catch (e) {
    problem.value = (e as Error).message
  }
  busy.value = false
}
</script>

<template>
  <RDialog v-model:open="open" :title="T.importTitle" :close-label="T.close" :dismissible="!busy">
    <div class="grid gap-4">
      <div class="flex items-center gap-4">
        <p class="text-text-2 flex-1 text-sm">{{ T.importHow }}</p>
        <RButton icon="i-jannchie-copy" :copy="prompt" :copied-label="T.copied">{{ T.copyPrompt }}</RButton>
      </div>
      <RDropzone v-slot="{ over }" :label="T.choose" accept=".json" :disabled="busy" class="h-40 w-full" @files="files => take(files[0])" @rejected="problem = T.onlyJson">
        <span class="i-jannchie-upload" aria-hidden="true" />
        {{ busy ? T.building : over ? T.release : T.dropHere }}
      </RDropzone>
      <div v-if="problem" class="callout callout--danger" role="alert">
        <span class="i-jannchie-alert-circle" aria-hidden="true" />
        <div class="problem">{{ problem }}</div>
        <RButton :copy="problem" :label="T.copyProblem" :copied-label="T.copied" size="sm" />
      </div>
    </div>
  </RDialog>
</template>
