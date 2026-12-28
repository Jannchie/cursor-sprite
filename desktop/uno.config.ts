import presetWind4 from '@unocss/preset-wind4'
import { presetRoku } from '@roku-ui/vue/uno'
import { defineConfig } from 'unocss'

// 组件类和 token 在 @roku-ui/vue；工具类只管布局和图标
export default defineConfig({
  presets: [presetRoku(), presetWind4()],
  content: { pipeline: { include: [/\.(vue|ts)($|\?)/] } },
})
