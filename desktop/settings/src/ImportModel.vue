<script setup lang="ts">
import { RButton, RDialog, RDropzone } from '@roku-ui/vue'
import { ref, watch } from 'vue'
import prompt from '../../../docs/character-prompt.txt?raw'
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
  <RDialog v-model:open="open" title="导入模型" close-label="关闭" :dismissible="!busy">
    <div class="grid gap-4">
      <div class="flex items-center gap-4">
        <p class="text-text-2 flex-1 text-sm">把提示词发给 AI，在末尾写上想要的角色，再把 AI 给的 .json 文件选进来或拖进来。</p>
        <RButton :copy="prompt">复制 AI 提示词</RButton>
      </div>
      <RDropzone v-slot="{ over }" label="选择模型文件" accept=".json" :disabled="busy" class="h-40 w-full" @files="files => take(files[0])" @rejected="problem = '只能导入 .json 文件'">
        <span class="i-jannchie-upload" aria-hidden="true" />
        {{ busy ? '正在生成' : over ? '松开即可导入' : '拖入 .json 文件，或点击选择' }}
      </RDropzone>
      <div v-if="problem" class="callout callout--danger" role="alert">
        <span class="i-jannchie-alert-circle" aria-hidden="true" />
        <div class="problem">{{ problem }}</div>
        <RButton :copy="problem" label="复制问题" copied-label="已复制" size="sm" />
      </div>
    </div>
  </RDialog>
</template>
