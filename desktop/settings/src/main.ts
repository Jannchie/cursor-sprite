import '@roku-ui/vue/reset.css'
import '@roku-ui/vue/components.css'
import './app.css'
import 'virtual:uno.css'
import '@roku-ui/vue/tokens.css'
import { createApp } from 'vue'
import App from './App.vue'

// 窗口按钮在左边，标题要让开
if (navigator.userAgent.includes('Macintosh')) document.documentElement.classList.add('mac')

createApp(App).mount('#app')
