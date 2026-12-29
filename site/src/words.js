const WORDS = {
  zh: {
    lead: '跟着指针跑的 3D 角色，有猫、企鹅和史莱姆，可用于网页和 Windows 桌面。', tap: '点一下屏幕，它就跑过去。', get: '下载 Windows 版', cats: '角色', add: '添加', remove: (name) => `移除${name}`, colour: '颜色', size: '大小', footprints: '脚印', shy: '输入密码时背过身', tryShy: '点这里试试',
    web: '用在网页上', copy: '复制代码', copied: '已复制', docs: '全部选项', own: '做一个自己的角色', how: '复制 prompt 发给任意 AI，在末尾写上想要的角色，也可以附照片。AI 会给出一个 .json 文件，放到下面。这样做出的角色都是四足体型，其他体型需要按模型格式自己建模。', prompt: '复制 prompt', load: '选择或拖入 .json 文件', busy: '正在生成…', format: '模型格式',
    names: { shorthair: '美国短毛猫', kimera: '蓝白猫', penguin: '企鹅', slime: '史莱姆', black: '黑猫', white: '白猫', tuxedo: '黑白猫' },
  },
  ja: {
    lead: 'ポインターを追いかける 3D キャラクター。猫、ペンギン、スライムがいて、ウェブページと Windows のデスクトップで使える。', tap: '画面をタップすると、そこへ走る。', get: 'Windows 版をダウンロード', cats: 'キャラクター', add: '追加', remove: (name) => `${name}を外す`, colour: '色', size: '大きさ', footprints: '足跡', shy: 'パスワード入力中は背を向ける', tryShy: 'ここをクリック',
    web: 'ウェブページで使う', copy: 'コードをコピー', copied: 'コピーしました', docs: 'すべてのオプション', own: '自分のキャラクターを作る', how: 'プロンプトをコピーして AI に渡し、末尾に作りたいキャラクターを書く。写真を添えてもよい。AI が作った .json ファイルを下に入れる。この方法で作れるのは四足の体型で、それ以外はモデル形式に沿って自分でモデリングする。', prompt: 'プロンプトをコピー', load: '.json ファイルを選択またはドロップ', busy: '作成中…', format: 'モデル形式',
    names: { shorthair: 'アメリカンショートヘア', kimera: '青白の猫', penguin: 'ペンギン', slime: 'スライム', black: '黒猫', white: '白猫', tuxedo: '白黒の猫' },
  },
  en: {
    lead: '3D characters that follow the pointer: cats, a penguin and a slime, for web pages and the Windows desktop.', tap: 'Tap anywhere and it runs there.', get: 'Download for Windows', cats: 'Characters', add: 'Add', remove: (name) => `Remove ${name}`, colour: 'Colour', size: 'Size', footprints: 'Footprints', shy: 'Look away from passwords', tryShy: 'Click here to try',
    web: 'On a web page', copy: 'Copy the code', copied: 'Copied', docs: 'All options', own: 'Make your own character', how: 'Copy the prompt into any AI chat and describe the character at the end, with a photo if you like. The AI makes a .json file: add it below. Characters made this way go on four legs; for any other build, make a model in the model format.', prompt: 'Copy the prompt', load: 'Choose or drop a .json file', busy: 'Building…', format: 'Model format',
    names: { shorthair: 'American Shorthair', kimera: 'Blue and white', penguin: 'Penguin', slime: 'Slime', black: 'Black', white: 'White', tuxedo: 'Tuxedo' },
  },
}
export const lang = navigator.languages.map((l) => l.slice(0, 2)).find((l) => l in WORDS) || 'en'
export const T = WORDS[lang]
