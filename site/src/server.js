import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import App from './App.vue'
import { lang } from './words.js'

export function render(l) {
  lang.value = l
  return renderToString(createSSRApp(App))
}
