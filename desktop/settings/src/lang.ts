import { computed, ref, watch } from 'vue'
import { MODEL_NAMES, NAMES, speaks, tagOf, WORDS } from '../../shared/words.js'
import type { Lang } from './desktop'

/** 主进程按设置和系统语言定好后送过来；在那之前先按浏览器的 */
export const lang = ref<Lang>(speaks([...navigator.languages]) as Lang)
export const T = computed(() => WORDS[lang.value])
export const names = computed<Record<string, string>>(() => ({ ...NAMES[lang.value], ...MODEL_NAMES[lang.value] }))
watch(lang, (l) => { document.documentElement.lang = tagOf(l); document.title = WORDS[l].settings }, { immediate: true })
