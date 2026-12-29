import { computed, ref, watch } from 'vue'

const WORDS = {
  zh: {
    lead: '跟着指针跑的 3D 角色，可用于网页和 Windows 桌面。除了自带的猫、企鹅和史莱姆，还可以制作并导入任意你喜欢的角色。', make: '制作角色', tap: '点一下屏幕，它就跑过去。', get: '下载 Windows 版', cats: '角色', add: '添加', remove: (name) => `移除${name}`, colour: '颜色', size: '大小', footprints: '脚印', shy: '输入密码时背过身', tryShy: '点这里试试',
    web: '用在网页上', copy: '复制代码', copied: '已复制', docs: '全部选项', own: '任意角色，自己做', how: '复制 prompt 发给任意 AI，在末尾写上喜欢的角色，也可以附照片。AI 会给出一个 .json 文件，放到下面，它就会出现在页面上；Windows 版也能导入。这样做出的是四足体型；双足、无足等任意体型，可以让 Claude Code 这类能运行程序的 AI 用下面的 skill 制作。', prompt: '复制 prompt', load: '选择或拖入 .json 文件', busy: '正在生成…', format: '模型格式', examples: '示例模型', download: '下载',
    borrowed: { anoko: 'Anoko', ginger: '橘猫', faputa: '法普塔', maa: '麻啊啊桑', bunbot: 'Bunbot' },
    names: { shorthair: '美国短毛猫', 'hachiware-kimera': 'Hachiware Kimera', penguin: '企鹅', slime: '史莱姆', black: '黑猫', white: '白猫', tuxedo: '黑白猫' },
  },
  ja: {
    lead: 'ポインターを追いかける 3D キャラクター。ウェブページと Windows のデスクトップで使える。猫、ペンギン、スライムに加えて、好きなキャラクターを自由に作って読み込める。', make: 'キャラクターを作る', tap: '画面をタップすると、そこへ走る。', get: 'Windows 版をダウンロード', cats: 'キャラクター', add: '追加', remove: (name) => `${name}を外す`, colour: '色', size: '大きさ', footprints: '足跡', shy: 'パスワード入力中は背を向ける', tryShy: 'ここをクリック',
    web: 'ウェブページで使う', copy: 'コードをコピー', copied: 'コピーしました', docs: 'すべてのオプション', own: '好きなキャラクターを作る', how: 'プロンプトをコピーして AI に渡し、末尾に好きなキャラクターを書く。写真を添えてもよい。AI が作った .json ファイルを下に入れると、このページに現れる。Windows 版でも読み込める。この方法で作れるのは四足の体型。二足や足のないものなど、どんな体型でも、Claude Code のようにプログラムを実行できる AI なら下のスキルで作れる。', prompt: 'プロンプトをコピー', load: '.json ファイルを選択またはドロップ', busy: '作成中…', format: 'モデル形式', examples: 'サンプルモデル', download: 'ダウンロード',
    borrowed: { anoko: 'あのこ', ginger: '茶トラ', faputa: 'ファプタ', maa: 'マアアさん', bunbot: 'Bunbot' },
    names: { shorthair: 'アメリカンショートヘア', 'hachiware-kimera': 'ハチワレキメラ', penguin: 'ペンギン', slime: 'スライム', black: '黒猫', white: '白猫', tuxedo: '白黒の猫' },
  },
  en: {
    lead: '3D characters that follow the pointer, on web pages and the Windows desktop. Cats, a penguin and a slime come with it, and you can make and import any character you like.', make: 'Make a character', tap: 'Tap anywhere and it runs there.', get: 'Download for Windows', cats: 'Characters', add: 'Add', remove: (name) => `Remove ${name}`, colour: 'Colour', size: 'Size', footprints: 'Footprints', shy: 'Look away from passwords', tryShy: 'Click here to try',
    web: 'On a web page', copy: 'Copy the code', copied: 'Copied', docs: 'All options', own: 'Make any character you like', how: 'Copy the prompt into any AI chat and describe the character at the end, with a photo if you like. The AI makes a .json file: add it below and the character appears on this page. The Windows app imports it too. Characters made this way go on four legs. For two legs, none, or any other build, give the skill below to an AI that can run programs, such as Claude Code.', prompt: 'Copy the prompt', load: 'Choose or drop a .json file', busy: 'Building…', format: 'Model format', examples: 'Examples', download: 'Download',
    borrowed: { anoko: 'Anoko', ginger: 'Ginger', faputa: 'Faputa', maa: 'Maaa-san', bunbot: 'Bunbot' },
    names: { shorthair: 'American Shorthair', 'hachiware-kimera': 'Hachiware Kimera', penguin: 'Penguin', slime: 'Slime', black: 'Black', white: 'White', tuxedo: 'Tuxedo' },
  },
}
export const LANGS = { zh: '中文', ja: '日本語', en: 'English' }
const kept = () => { try { return localStorage.getItem('lang') } catch { return null } }
/** The one in the address, else the one picked last time, else the first that the browser asks for. */
export const lang = ref([new URLSearchParams(location.search).get('lang'), kept(), ...navigator.languages.map((l) => l.slice(0, 2))].find((l) => Object.hasOwn(WORDS, l)) || 'en')
export const T = computed(() => WORDS[lang.value])
watch(lang, (l) => { document.documentElement.lang = l === 'zh' ? 'zh-CN' : l }, { immediate: true })

export function speak(l) {
  lang.value = l
  try { localStorage.setItem('lang', l) } catch {}
  const url = new URL(location)
  if (!url.searchParams.has('lang')) return
  url.searchParams.set('lang', l) // or a reload would bring the old one back
  history.replaceState(null, '', url)
}
