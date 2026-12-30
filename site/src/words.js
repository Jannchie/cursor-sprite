import { computed, ref, watch } from 'vue'
import { LANGS, NAMES, speaks, tagOf } from '../../desktop/shared/words.js'
import { META, PATHS } from './meta.js'

const WORDS = {
  zh: {
    lead: '跟着指针跑的 3D 角色，用在网页和 Windows 桌面上。', tap: '点一下屏幕，它就跑过去。', dark: '深色模式', get: '下载 Windows 版', cats: '选一个角色', cast: '页面上的角色', add: '再加一只', remove: (name) => `移除${name}`, colour: '颜色', file: '模型文件', size: '大小', footprints: '脚印', friends: '带上跟班', shy: '输入密码时背过身', tryShy: '密码',
    web: '用在网页上', copy: '复制代码', copied: '已复制', docs: '全部选项', own: '制作自己的角色', step: '发给 AI，末尾写上想要的角色', other: '其他体型（双足、无足等）', prompt: '复制 prompt', load: '选择或拖入 .json', busy: '正在生成…', format: '模型格式', download: '下载',
    actions: '动作', moves: { left: '左键', middle: '中键', right: '右键', roll: '滚轮', dizzy: '头晕', sleep: '睡觉', purr: '转圈撒娇', fall: '晕倒', groom: '梳理', stretch: '伸懒腰', meow: '叫一声', dance: '跳舞', flap: '拍尾巴', showOff: '炫耀' },
    borrowed: { anoko: 'Anoko', ginger: '橘猫', faputa: '法普塔', maa: '麻啊啊桑', bunbot: 'Bunbot', siren: '塞壬' },
  },
  ja: {
    lead: 'ポインターを追いかける 3D キャラクター。ウェブページと Windows のデスクトップで。', tap: '画面をタップすると、そこへ走る。', dark: 'ダークモード', get: 'Windows 版をダウンロード', cats: 'キャラクターを選ぶ', cast: 'ページにいるキャラクター', add: 'もう 1 匹追加', remove: (name) => `${name}を外す`, colour: '色', file: 'モデルファイル', size: '大きさ', footprints: '足あと', friends: 'お供を連れてくる', shy: 'パスワード入力中は背を向ける', tryShy: 'パスワード',
    web: 'ウェブページで使う', copy: 'コードをコピー', copied: 'コピーしました', docs: 'すべてのオプション', own: '自分のキャラクターを作る', step: '末尾に作りたいキャラクターを書いて AI に渡す', other: 'その他の体型（二足、足なしなど）', prompt: 'プロンプトをコピー', load: '.json を選択またはドロップ', busy: '作成中…', format: 'モデル形式', download: 'ダウンロード',
    actions: '動き', moves: { left: '左ボタン', middle: '中ボタン', right: '右ボタン', roll: 'ホイール', dizzy: 'ふらふら', sleep: '眠る', purr: '甘える', fall: '倒れる', groom: '毛づくろい', stretch: '伸び', meow: '鳴く', dance: '踊る', flap: '尾を打つ', showOff: '見せびらかす' },
    borrowed: { anoko: 'あのこ', ginger: '茶トラ', faputa: 'ファプタ', maa: 'マアアさん', bunbot: 'Bunbot', siren: 'セイレーン' },
  },
  en: {
    lead: '3D characters that follow the pointer, on web pages and the Windows desktop.', tap: 'Tap anywhere and it runs there.', dark: 'Dark mode', get: 'Download for Windows', cats: 'Choose a character', cast: 'Characters on the page', add: 'Add another', remove: (name) => `Remove ${name}`, colour: 'Colour', file: 'Model file', size: 'Size', footprints: 'Footprints', friends: 'Bring followers', shy: 'Look away from passwords', tryShy: 'Password',
    web: 'Use it on a web page', copy: 'Copy the code', copied: 'Copied', docs: 'All options', own: 'Make your own character', step: 'Give it to an AI, with the character you want at the end', other: 'Other builds, such as two legs or none', prompt: 'Copy the prompt', load: 'Choose or drop a .json', busy: 'Building…', format: 'Model format', download: 'Download',
    actions: 'Moves', moves: { left: 'Left button', middle: 'Middle button', right: 'Right button', roll: 'Wheel', dizzy: 'Dizzy', sleep: 'Sleep', purr: 'Purr', fall: 'Fall over', groom: 'Groom', stretch: 'Stretch', meow: 'Call', dance: 'Dance', flap: 'Flap', showOff: 'Show off' },
    borrowed: { anoko: 'Anoko', ginger: 'Ginger', faputa: 'Faputa', maa: 'Maaa-san', bunbot: 'Bunbot', siren: 'Siren' },
  },
  ko: {
    lead: '포인터를 따라다니는 3D 캐릭터. 웹 페이지와 Windows 바탕 화면에서 쓸 수 있습니다.', tap: '화면을 탭하면 그곳으로 달려갑니다.', dark: '다크 모드', get: 'Windows용 다운로드', cats: '캐릭터 고르기', cast: '페이지에 있는 캐릭터', add: '하나 더 추가', remove: (name) => `${name} 내보내기`, colour: '색', file: '모델 파일', size: '크기', footprints: '발자국', friends: '꼬마 친구 데려오기', shy: '비밀번호 입력 중에는 등 돌리기', tryShy: '비밀번호',
    web: '웹 페이지에 넣기', copy: '코드 복사', copied: '복사됨', docs: '모든 옵션', own: '나만의 캐릭터 만들기', step: '끝에 원하는 캐릭터를 적어 AI에 보내기', other: '다른 체형(두 발, 발 없음 등)', prompt: '프롬프트 복사', load: '.json 선택 또는 끌어다 놓기', busy: '만드는 중…', format: '모델 형식', download: '다운로드',
    actions: '동작', moves: { left: '왼쪽 버튼', middle: '가운데 버튼', right: '오른쪽 버튼', roll: '휠', dizzy: '어질어질', sleep: '잠자기', purr: '애교', fall: '쓰러지기', groom: '몸단장', stretch: '기지개', meow: '울기', dance: '춤추기', flap: '꼬리 치기', showOff: '뽐내기' },
    borrowed: { anoko: 'Anoko', ginger: '치즈 고양이', faputa: '파푸타', maa: '마아 씨', bunbot: 'Bunbot', siren: '세이렌' },
  },
}
export { LANGS }
const here = !import.meta.env.SSR
const kept = () => { try { return localStorage.getItem('lang') } catch { return null } }
/** The one of the address, else the one picked last time, else the first that the browser asks for. */
const first = () => Object.keys(PATHS).find((l) => l !== 'en' && location.pathname.startsWith(PATHS[l])) ?? speaks([new URLSearchParams(location.search).get('lang'), kept(), ...navigator.languages])
export const lang = ref(here ? first() : 'en')
export const T = computed(() => ({ ...WORDS[lang.value], names: NAMES[lang.value] }))
if (here) watch(lang, (l) => { document.documentElement.lang = tagOf(l); document.title = META[l].title }, { immediate: true })

/** Change the language without loading the page anew, which would send the characters away. */
export function speak(l) {
  lang.value = l
  try { localStorage.setItem('lang', l) } catch {}
  history.replaceState(null, '', PATHS[l] + location.hash)
}
