<p align="center">
  <h1 align="center">Cursor Sprite</h1>
  <p align="center">
    <a href="README.md">English</a> · <a href="README.zh.md">中文</a> · 日本語
  </p>
  <p align="center">
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="license" /></a>
    <a href="https://harl.jannchie.com/u/jannchie?project=cursor-sprite"><img src="https://harl.jannchie.com/badge/jannchie/tokens.svg?project=cursor-sprite&amp;range=all&amp;lang=ja" alt="Harness Tokens" /></a>
    <a href="https://harl.jannchie.com/u/jannchie?project=cursor-sprite"><img src="https://harl.jannchie.com/badge/jannchie/cost.svg?project=cursor-sprite&amp;range=all&amp;lang=ja" alt="Harness 費用" /></a>
    <a href="https://harl.jannchie.com/u/jannchie?project=cursor-sprite"><img src="https://harl.jannchie.com/badge/jannchie/hours.svg?project=cursor-sprite&amp;range=all&amp;lang=ja" alt="Harness 時間" /></a>
  </p>
</p>

マウスポインターを追いかける 3D キャラクター。ウェブページ上でも、Windows のデスクトップ全体でも動作する。ウェブ版は単一の JavaScript ファイルで、依存関係はない。

**好きなキャラクターを自由に作って読み込める**。AI に説明するか写真を渡すと、読み込み可能なモデルファイルが得られる。猫、ペンギン、スライムを内蔵する。[作り方](#好きなキャラクターを作って読み込む)

![ポインターを追い、跳び、手を出し、転がり、目を回し、眠る猫と、猫の群れ](docs/demo.gif)

キャラクターはボーン付きの 3D モデルで、WebGL2 により線画調に描画される。歩行は連番画像ではなく毎フレーム計算される。接地した足は次の一歩までページ上に固定されるため、足を滑らせることなく任意の方向へ向きを変えられる。

- ポインターを追従し、静止すると座り、毛づくろいをし、眠る
- クリックでポインターに手を出し、ホイール操作で転がる
- キャンバスはポインターイベントを受け取らず、クリック、リンク、テキスト選択を妨げない
- タッチ専用端末、および視差効果を減らす設定が有効な環境では起動しない

## 好きなキャラクターを作って読み込む

内蔵のキャラクター以外も、次の二つの方法で作れる。

- **AI チャット**：四足の体型に対応する。プロンプト一つで作れる。
- **プログラムを実行できる AI**（Claude Code など）：二足、六本足、足のないもの、翼のあるものを含め、あらゆる体型に対応する。AI がモデリング用のスクリプトを書くか Blender を操作し、モデル、ボーン、動きを作る。必須の動きは立ち姿のみで、歩き方や待機中の動きは自由に作れる。内蔵のペンギンとスライムもスクリプトで生成している。

### AI チャットで作る

次のプロンプトの末尾に好きなキャラクターを書く。写真を添えてもよい。

```text
https://cursor.jannchie.com/character-prompt.txt を読み、その指示に従ってください。作りたいキャラクター：太った茶トラで、耳が折れている
```

ウェブを閲覧できない AI には、[プロンプトの全文](docs/character-prompt.txt)をコピーして渡す。AI は `.json` ファイルを返す。

### Claude Code で作る

本リポジトリをクローンし、その中で Claude Code を起動してキャラクターを説明する。[make-character-model](.claude/skills/make-character-model/SKILL.md) スキルが、モデルの作り方と、あらゆる角度からの確認方法を示す。

```text
キャラクターを作って：二足で歩く小さなロボット。丸い頭にアンテナが一本
```

### 読み込む

どちらの方法で作った `.json` ファイルも、Windows 版（0.1.3 以降）の設定画面または[デモページ](https://cursor.jannchie.com)で読み込む。コードからも読み込める。

```js
const name = await CursorSprite.load('my-cat.json') // アドレス、File、またはテキスト
CursorSprite.start({ coat: name })
```

[モデル形式](docs/model-format.md)（英語）に `.json` ファイルの全仕様を記載している。自作のモデルを 3D ソフトから書き出す際にも使える。

### サンプルモデル

そのまま読み込めるモデル。[デモページ](https://cursor.jannchie.com/?lang=ja#examples)ではワンクリックで試用できる。

| プレビュー | キャラクター | 体型 | 出典 | ファイル |
|---|---|---|---|---|
| <img src="docs/examples/anoko.webp" height="110" alt="あのこ"> | あのこ | 四足 | 非公式ファンモデル、個人利用のみ | [anoko.json](https://cursor.jannchie.com/models/anoko.json) |
| <img src="docs/examples/ginger.webp" height="110" alt="茶トラ"> | 茶トラ | 四足 | 本プロジェクトで制作、個人利用のみ | [ginger.json](https://cursor.jannchie.com/models/ginger.json) |
| <img src="docs/examples/faputa.webp" height="110" alt="ファプタ"> | ファプタ | 二足四腕、走行時は手も使用 | DimitriyArts の[モデル](https://sketchfab.com/3d-models/acadaa63eaa241ff81952352e3dca34b)を改変、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [faputa.json](https://cursor.jannchie.com/models/faputa.json) |
| <img src="docs/examples/maa.webp" height="110" alt="マアアさん"> | マアアさん | 足なし、直立で滑走 | Hasksoft の[モデル](https://sketchfab.com/3d-models/maa-san-made-in-abyss-dd28e4eb4d6a4941beeb847e05d71664)を改変、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [maa.json](https://cursor.jannchie.com/models/maa.json) |
| <img src="docs/examples/bunbot.webp" height="110" alt="Bunbot"> | Bunbot | 二足 | 非公式ファンモデル、個人利用のみ | [bunbot.json](https://cursor.jannchie.com/models/bunbot.json) |
| <img src="docs/examples/siren.webp" height="110" alt="セイレーン"> | セイレーン | 足なし、待機中に踊り、小さな人魚 2 匹を連れてこられる | 非公式ファンモデル、個人利用のみ | [siren.json](https://cursor.jannchie.com/models/siren.json) |

## デスクトップ版

[Releases](https://github.com/Jannchie/cursor-sprite/releases/latest) からインストーラーを入手する。64 ビット版の Windows 10 以降が必要である。インストーラーにはコード署名がないため、初回実行時に SmartScreen の警告が表示される場合がある。

キャラクターはすべてのウィンドウの上で動き、クリックもフォーカスも奪わない。トレイアイコンをクリックすると、1 体ずつ追加し（最大 12 体、重複可）、大きさと自動起動を設定できる。更新は GitHub Releases から取得する。0.2.1 以降の版には例のキャラクターもすべて含まれ、読み込みは不要である。画面表示は日本語、中国語、英語、韓国語に対応する。

## ウェブ版

[`dist/cursor-sprite.js`](dist/cursor-sprite.js) をサイトに配置して起動する。

```html
<script src="cursor-sprite.js"></script>
<script>
  const cat = CursorSprite.start({ size: 200 })
  // cat.stop() でキャラクターとイベントリスナーを取り除く
</script>
```

[オンラインデモ](https://cursor.jannchie.com)でウェブ版を試せる。

| オプション | 既定値 | |
|---|---|---|
| `size` | `200` | キャラクターの大きさ（CSS ピクセル） |
| `coat` | `shorthair` | キャラクターの外見：`shorthair`（アメリカンショートヘア）、`hachiware-kimera`、`penguin`（二足で歩き、速いときは腹ばいで滑るペンギン）、または `slime`（足がなく、跳ねて移動するスライム）。Hachiware Kimera は任意の色を指定できる：`hachiware-kimera#f0563a` |
| `count` | なし | キャラクターの数（最大 30 体）。互いに間隔を保ち、移動中は避け合う。実行中も `cat.count` で変更できる |
| `coats` | なし | 混成の群れに順に割り当てる外見。例：`['shorthair', 'hachiware-kimera']`。実行中は `cat.cast` で 1 体ずつ指定できる |
| `fidgets` | `true` | ポインターが止まっている間、ときどき自分の動作をランダムに行う |
| `sleepAfter` | `20000` | 静止してから眠るまでのミリ秒数 |
| `dizzyAfter` | `2` | ポインターがキャラクターの周りを何周すると目を回すか。`0` では目を回さない |
| `footprints` | `false` | 歩いた跡に足跡を残す。数秒で消える |
| `shy` | `true` | パスワード欄にフォーカスがある間、入力欄に背を向けて目を覆う。判定するのは入力欄の種類のみで、入力内容は読み取らない。別オリジンの iframe 内の欄は判定できない |
| `hideCursor` | `false` | システムのポインターを隠し、点で置き換える |
| `contextMenu` | `false` | ページの右クリックメニューを残す。無効時、右ボタンは専用の叩く動作に使う。入力欄のメニューは維持され、Shift + 右クリックでは常にメニューが開く |
| `friends` | `false` | セイレーンの小さな人魚 2 匹など、キャラクターに付くお供を連れてくる。お供は後を追い、一緒に踊る。数には含まれず、群れでは `cat.friends` でいつでも切り替えられる |
| `force` | `false` | タッチ端末や視差効果を減らす設定でも起動する |

[`dist/cursor-sprite-classic.js`](dist/cursor-sprite-classic.js) は初期版の猫 `black`、`white`、`tuxedo` を収め、API は共通である。両方のファイルを読み込むと、すべての外見を一つの群れに混在させられる。

左・中・右ボタンにはそれぞれ専用の叩く動作があり、軌道は毎回少し変わる。ホイールでは丸まって転がる。`cat.play(name)` で動作を指定し、`cat.moves` で一覧を得る：`left`、`middle`、`right`、`roll`、`dizzy`、`sleep`、`purr`、`fall`、および `groom` や `dance` などキャラクター独自の動作。`cat.loading(true)` は頭上に読み込み表示を出す。ほかに見せたくない場面では `cat.lookAway(true)` で背を向けさせ、`cat.lookAway(false)` で戻す。

## 外部リソース

本プロジェクトの操作への反応とその実装は、Bitan 氏の [Cat cursor](https://www.catcursor.space/) を大いに参考にしている。Windows、macOS、Linux に対応した有料のデスクトップアプリである。

| リソース | 用途 | ライセンス |
|---|---|---|
| Diskette96 氏の [Cute Little Kitty](https://sketchfab.com/3d-models/4f9683c841424010aaeb36b069025667) | 初期版の猫：`dist/cursor-sprite-classic.js`、`dist/sticker-cat.*`、`orig_texture.png`、`uv.json`。現在の猫は独自に制作したメッシュを使用し、このモデルのボーン名のみを引き継ぐ。[変更点](assets/cute-little-kitty/CREDITS.md) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Electron](https://www.electronjs.org)、[electron-updater](https://www.electron.build)、[Koffi](https://koffi.dev)、[Vue](https://vuejs.org)、[Roku UI](https://www.npmjs.com/package/@roku-ui/vue) | デスクトップ版 | MIT（Roku UI は ISC） |
| [Blender](https://www.blender.org) | モデルの生成と姿勢の収録。配布物には含まれない | GPL |
| [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) | 初期 2D 版のフレーム描画。配布物には含まれない | MIT |

`dist/cursor-sprite.js` は実行時に外部のライブラリ、フォント、画像を読み込まない。

## ライセンス

コードは [MIT ライセンス](LICENSE)で公開する。ただし、次の 3 点を除く。

- **キャラクター**：キャラクターデザイン、`assets/hachiware-kimera/`、`models/`（下記の 2 ファイルを除く）、`docs/demo.gif`、および `dist/cursor-sprite.js` に埋め込まれたモデルデータは MIT ライセンスの対象外であり、利用は許諾されない。ただし、[サンプルモデル](#サンプルモデル)のファイルは、個人利用に限りダウンロードして読み込める。
- **Cute Little Kitty**：`assets/cute-little-kitty/`、`dist/cursor-sprite-classic.js` 内のモデル、`dist/sticker-cat.*`、`orig_texture.png`、`uv.json` は、Diskette96 氏の [Cute Little Kitty](https://sketchfab.com/3d-models/4f9683c841424010aaeb36b069025667) またはその派生物であり、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) に従う。詳細は [CREDITS](assets/cute-little-kitty/CREDITS.md) を参照。
- **ファプタとマアアさん**：`models/faputa.json` は DimitriyArts 氏の[モデル](https://sketchfab.com/3d-models/acadaa63eaa241ff81952352e3dca34b)、`models/maa.json` は Hasksoft 氏の[モデル](https://sketchfab.com/3d-models/maa-san-made-in-abyss-dd28e4eb4d6a4941beeb847e05d71664)を改変したもので、いずれも [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) に従う。メッシュと配色を調整し、骨格と動きを追加した。キャラクターの権利は『メイドインアビス』の権利者に帰属する。
