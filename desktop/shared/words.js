// The languages, and all words of the desktop app. The website takes the languages and names from here as well.
export const LANGS = { zh: '中文', ja: '日本語', en: 'English', ko: '한국어' }

/** The first of these that there are words for; each may be a whole tag, such as zh-CN. */
export const speaks = (tags) => tags.map((tag) => String(tag ?? '').toLowerCase().split('-')[0]).find((l) => Object.hasOwn(LANGS, l)) ?? 'en'
export const tagOf = (lang) => (lang === 'zh' ? 'zh-CN' : lang)

/** What the characters that come with it are called. */
export const NAMES = {
  zh: { shorthair: '美国短毛猫', 'hachiware-kimera': 'Hachiware Kimera', penguin: '企鹅', slime: '史莱姆', black: '黑猫', white: '白猫', tuxedo: '黑白猫' },
  ja: { shorthair: 'アメリカンショートヘア', 'hachiware-kimera': 'ハチワレキメラ', penguin: 'ペンギン', slime: 'スライム', black: '黒猫', white: '白猫', tuxedo: '白黒の猫' },
  en: { shorthair: 'American Shorthair', 'hachiware-kimera': 'Hachiware Kimera', penguin: 'Penguin', slime: 'Slime', black: 'Black', white: 'White', tuxedo: 'Tuxedo' },
  ko: { shorthair: '아메리칸 쇼트헤어', 'hachiware-kimera': '하치와레 키메라', penguin: '펭귄', slime: '슬라임', black: '검은 고양이', white: '흰 고양이', tuxedo: '턱시도 고양이' },
}

/** And those from the model files that come with it. */
export const MODEL_NAMES = {
  zh: { anoko: 'Anoko', ginger: '橘猫', faputa: '法普塔', maa: '麻啊啊桑', bunbot: 'Bunbot', siren: '塞壬' },
  ja: { anoko: 'あのこ', ginger: '茶トラ', faputa: 'ファプタ', maa: 'マアアさん', bunbot: 'Bunbot', siren: 'セイレーン' },
  en: { anoko: 'Anoko', ginger: 'Ginger', faputa: 'Faputa', maa: 'Maaa-san', bunbot: 'Bunbot', siren: 'Siren' },
  ko: { anoko: 'Anoko', ginger: '치즈 고양이', faputa: '파푸타', maa: '마아 씨', bunbot: 'Bunbot', siren: '세이렌' },
}

export const WORDS = {
  zh: {
    settings: '设置', pause: '暂停', autostart: '开机启动', quit: '退出', language: '语言', system: '跟随系统',
    check: '检查更新', restart: '重启并更新', restartTo: (v) => `重启并更新到 ${v}`, downloading: (v) => `正在下载 ${v}`, downloaded: (v) => `${v} 已下载`,
    latest: '已是最新版本', failed: (why) => `检查更新失败：${why}`, noteBody: '点此重启更新',
    here: '桌面上', add: '添加', import: '导入', drop: (n) => `移除 ${n}`, remove: (n) => `删除 ${n}`, removeAsk: (n) => `删除 ${n}？`,
    removeNote: '无法恢复。', unusable: '这个模型已损坏，用不了。', delete: '删除', ok: '确定', cancel: '取消', close: '关闭',
    colour: '颜色', colours: ['原来的蓝', '红', '绿', '黄', '蓝'], otherColour: '其他颜色', basedOn: '改自',
    behaviour: '行为', friends: '带上跟班', size: '大小', pixels: (n) => `${n} 像素`, sleep: '静止后睡觉', dizzy: '绕圈后头晕', never: '从不',
    seconds: (n) => `${n} 秒`, minutes: (n) => `${n} 分钟`, circles: (n) => `${n} 圈`, footprints: '脚印',
    shy: '输入密码时背过身', shyNote: '不读取输入内容', app: '应用', version: '版本',
    importTitle: '导入模型', importHow: '把提示词发给 AI，写上想要的角色，再导入得到的 .json。', copyPrompt: '复制 AI 提示词', copied: '已复制',
    choose: '选择模型文件', onlyJson: '只能导入 .json 文件', building: '正在生成', release: '松开导入', dropHere: '选择或拖入 .json', copyProblem: '复制问题',
    tooBig: '文件超过 8 MB', noJson: '文件里没有 JSON', badName: (n) => `"${n}" 不能用作名字，请换一个`, notSaved: '没能保存到磁盘',
  },
  ja: {
    settings: '設定', pause: '一時停止', autostart: 'ログイン時に起動', quit: '終了', language: '言語', system: 'システムに合わせる',
    check: 'アップデートを確認', restart: '再起動して更新', restartTo: (v) => `再起動して ${v} に更新`, downloading: (v) => `${v} をダウンロード中`, downloaded: (v) => `${v} をダウンロードしました`,
    latest: '最新バージョンです', failed: (why) => `アップデートを確認できませんでした：${why}`, noteBody: 'クリックして再起動',
    here: 'デスクトップ', add: '追加', import: '読み込む', drop: (n) => `${n}を外す`, remove: (n) => `${n}を削除`, removeAsk: (n) => `${n}を削除しますか？`,
    removeNote: '元に戻せません。', unusable: 'このモデルは壊れていて使えません。', delete: '削除', ok: 'OK', cancel: 'キャンセル', close: '閉じる',
    colour: '色', colours: ['元の青', '赤', '緑', '黄', '青'], otherColour: 'その他の色', basedOn: '改変元：',
    behaviour: '動作', friends: 'お供を連れてくる', size: '大きさ', pixels: (n) => `${n} ピクセル`, sleep: '静止後に眠る', dizzy: '周回で目を回す', never: 'なし',
    seconds: (n) => `${n} 秒`, minutes: (n) => `${n} 分`, circles: (n) => `${n} 周`, footprints: '足あと',
    shy: 'パスワード入力中は背を向ける', shyNote: '入力内容は読み取りません', app: 'アプリ', version: 'バージョン',
    importTitle: 'モデルを読み込む', importHow: 'プロンプトに作りたいキャラクターを書き添えて AI に渡し、できた .json を読み込みます。', copyPrompt: 'プロンプトをコピー', copied: 'コピーしました',
    choose: 'モデルファイルを選択', onlyJson: '読み込めるのは .json ファイルだけです', building: '作成中', release: '放して読み込む', dropHere: '.json を選択またはドロップ', copyProblem: '問題をコピー',
    tooBig: 'ファイルが 8 MB を超えています', noJson: 'ファイルに JSON がありません', badName: (n) => `"${n}" は名前に使えません。別の名前にしてください`, notSaved: 'ディスクに保存できませんでした',
  },
  en: {
    settings: 'Settings', pause: 'Pause', autostart: 'Start at login', quit: 'Quit', language: 'Language', system: 'System default',
    check: 'Check for updates', restart: 'Restart and update', restartTo: (v) => `Restart and update to ${v}`, downloading: (v) => `Downloading ${v}`, downloaded: (v) => `${v} is downloaded`,
    latest: 'Up to date', failed: (why) => `Could not check for updates: ${why}`, noteBody: 'Click to restart',
    here: 'On the desktop', add: 'Add', import: 'Import', drop: (n) => `Take ${n} off`, remove: (n) => `Delete ${n}`, removeAsk: (n) => `Delete ${n}?`,
    removeNote: 'This cannot be undone.', unusable: 'This model is damaged and cannot be used. ', delete: 'Delete', ok: 'OK', cancel: 'Cancel', close: 'Close',
    colour: 'Colour', colours: ['Original blue', 'Red', 'Green', 'Yellow', 'Blue'], otherColour: 'Other colour', basedOn: 'Based on',
    behaviour: 'Behaviour', friends: 'Bring followers', size: 'Size', pixels: (n) => `${n} pixels`, sleep: 'Sleep after rest', dizzy: 'Dizzy after circling', never: 'Never',
    seconds: (n) => `${n} seconds`, minutes: (n) => (n === 1 ? '1 minute' : `${n} minutes`), circles: (n) => (n === 1 ? '1 circle' : `${n} circles`), footprints: 'Footprints',
    shy: 'Look away from passwords', shyNote: 'Never reads what is typed', app: 'App', version: 'Version',
    importTitle: 'Import a model', importHow: 'Give the prompt to an AI, add the character you want, then import the .json it makes.', copyPrompt: 'Copy the prompt', copied: 'Copied',
    choose: 'Choose a model file', onlyJson: 'Only .json files can be imported', building: 'Building', release: 'Release to import', dropHere: 'Choose or drop a .json', copyProblem: 'Copy the problem',
    tooBig: 'The file is larger than 8 MB', noJson: 'There is no JSON in the file', badName: (n) => `"${n}" cannot be used as a name; choose another`, notSaved: 'Could not save it to disk',
  },
  ko: {
    settings: '설정', pause: '일시 정지', autostart: '로그인할 때 시작', quit: '종료', language: '언어', system: '시스템 설정에 맞춤',
    check: '업데이트 확인', restart: '다시 시작하여 업데이트', restartTo: (v) => `다시 시작하여 ${v}(으)로 업데이트`, downloading: (v) => `${v} 다운로드 중`, downloaded: (v) => `${v} 다운로드 완료`,
    latest: '최신 버전입니다', failed: (why) => `업데이트를 확인하지 못했습니다: ${why}`, noteBody: '클릭하여 다시 시작',
    here: '바탕 화면', add: '추가', import: '가져오기', drop: (n) => `${n} 내보내기`, remove: (n) => `${n} 삭제`, removeAsk: (n) => `${n}: 삭제할까요?`,
    removeNote: '되돌릴 수 없습니다.', unusable: '이 모델은 손상되어 사용할 수 없습니다. ', delete: '삭제', ok: '확인', cancel: '취소', close: '닫기',
    colour: '색', colours: ['원래 파란색', '빨간색', '초록색', '노란색', '파란색'], otherColour: '다른 색', basedOn: '원작:',
    behaviour: '동작', friends: '꼬마 친구 데려오기', size: '크기', pixels: (n) => `${n}픽셀`, sleep: '멈춘 뒤 잠들기', dizzy: '빙빙 돌면 어지러움', never: '안 함',
    seconds: (n) => `${n}초`, minutes: (n) => `${n}분`, circles: (n) => `${n}바퀴`, footprints: '발자국',
    shy: '비밀번호 입력 중에는 등 돌리기', shyNote: '입력 내용은 읽지 않습니다', app: '앱', version: '버전',
    importTitle: '모델 가져오기', importHow: '프롬프트에 원하는 캐릭터를 적어 AI에 보내고, 받은 .json을 가져오세요.', copyPrompt: '프롬프트 복사', copied: '복사됨',
    choose: '모델 파일 선택', onlyJson: '.json 파일만 가져올 수 있습니다', building: '만드는 중', release: '놓아서 가져오기', dropHere: '.json 선택 또는 끌어다 놓기', copyProblem: '문제 복사',
    tooBig: '파일이 8MB를 넘습니다', noJson: '파일에 JSON이 없습니다', badName: (n) => `"${n}"은(는) 이름으로 쓸 수 없습니다. 다른 이름을 쓰세요`, notSaved: '디스크에 저장하지 못했습니다',
  },
}
