const WORDS = {
  zh: {
    lead: '跟着指针跑的 3D 小猫，可用于网页和 Windows 桌面。', tap: '点一下屏幕，猫就跑过去。', get: '下载 Windows 版', cats: '其他猫', colour: '颜色', size: '大小',
    web: '用在网页上', copy: '复制代码', copied: '已复制', docs: '全部选项', own: '做一只自己的猫', how: '复制 prompt 发给任意 AI，在末尾写上想要的猫，也可以附照片。AI 会给出一个 .json 文件，放到下面。', prompt: '复制 prompt', load: '选择或拖入 .json 文件', busy: '正在生成…', format: '模型格式',
    names: { shorthair: '美国短毛猫', kimera: '蓝白猫', black: '黑猫', white: '白猫', tuxedo: '黑白猫' },
  },
  ja: {
    lead: 'ポインターを追いかける 3D の猫。ウェブページと Windows のデスクトップで使える。', tap: '画面をタップすると、猫がそこへ走る。', get: 'Windows 版をダウンロード', cats: 'ほかの猫', colour: '色', size: '大きさ',
    web: 'ウェブページで使う', copy: 'コードをコピー', copied: 'コピーしました', docs: 'すべてのオプション', own: '自分の猫を作る', how: 'プロンプトをコピーして AI に渡し、末尾に作りたい猫を書く。写真を添えてもよい。AI が作った .json ファイルを下に入れる。', prompt: 'プロンプトをコピー', load: '.json ファイルを選択またはドロップ', busy: '作成中…', format: 'モデル形式',
    names: { shorthair: 'アメリカンショートヘア', kimera: '青白の猫', black: '黒猫', white: '白猫', tuxedo: '白黒の猫' },
  },
  en: {
    lead: 'A 3D cat that follows the pointer, for web pages and the Windows desktop.', tap: 'Tap anywhere and the cat runs there.', get: 'Download for Windows', cats: 'Other cats', colour: 'Colour', size: 'Size',
    web: 'On a web page', copy: 'Copy the code', copied: 'Copied', docs: 'All options', own: 'Make your own cat', how: 'Copy the prompt into any AI chat and describe the cat at the end, with a photo if you like. The AI makes a .json file: add it below.', prompt: 'Copy the prompt', load: 'Choose or drop a .json file', busy: 'Building…', format: 'Model format',
    names: { shorthair: 'American Shorthair', kimera: 'Blue and white', black: 'Black', white: 'White', tuxedo: 'Tuxedo' },
  },
}
export const lang = navigator.languages.map((l) => l.slice(0, 2)).find((l) => l in WORDS) || 'en'
export const T = WORDS[lang]
