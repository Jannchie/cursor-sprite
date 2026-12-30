<p align="center">
  <h1 align="center">Cursor Sprite</h1>
  <p align="center">
    <a href="README.md">English</a> · 中文 · <a href="README.ja.md">日本語</a>
  </p>
  <p align="center">
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="license" /></a>
    <a href="https://harl.jannchie.com/u/jannchie?project=cursor-sprite"><img src="https://harl.jannchie.com/badge/jannchie/tokens.svg?project=cursor-sprite&amp;range=all&amp;lang=zh-CN" alt="Harness Tokens" /></a>
    <a href="https://harl.jannchie.com/u/jannchie?project=cursor-sprite"><img src="https://harl.jannchie.com/badge/jannchie/cost.svg?project=cursor-sprite&amp;range=all&amp;lang=zh-CN" alt="Harness 费用" /></a>
    <a href="https://harl.jannchie.com/u/jannchie?project=cursor-sprite"><img src="https://harl.jannchie.com/badge/jannchie/hours.svg?project=cursor-sprite&amp;range=all&amp;lang=zh-CN" alt="Harness 时长" /></a>
  </p>
</p>

跟随鼠标指针的 3D 角色，可用于网页，也可在整个 Windows 桌面上运行。网页版为单个 JavaScript 文件，无依赖。

**可以制作并导入任意喜欢的角色**：向 AI 描述角色或附上照片，即可得到能够导入的模型文件。内置角色有猫、企鹅与史莱姆。[制作方法](#制作并导入任意角色)

![猫跟随指针、跳跃、伸爪、翻滚、眩晕、睡觉，以及一群猫](docs/demo.gif)

角色是带骨骼的 3D 模型，由 WebGL2 绘制成带墨线的平面画风。步态逐帧计算，不使用序列帧：每只脚落地后固定在页面上，直到下一次迈步，因此可朝任意方向转身，且脚下不打滑。

- 跟随指针移动；指针静止时坐下、舔毛、入睡
- 点击时伸爪拍打指针，滚动滚轮时随之翻滚
- 画布不接收指针事件，不影响点击、链接与文本选择
- 在仅支持触屏的设备上，或系统要求减少动态效果时，不启动

## 制作并导入任意角色

角色不限于内置的几种，制作方式有两种：

- **AI 对话工具**：适用于四足体型，只需一段 prompt。
- **能运行程序的 AI**，如 Claude Code：适用于任意体型，包括双足、六足、无足与带翅膀的角色。AI 编写建模脚本或操作 Blender，生成模型、骨骼与动作。动作仅要求站立一项，步态与待机动作均可自定。内置的企鹅与史莱姆即由脚本生成。

### 使用 AI 对话工具

在以下 prompt 末尾描述喜欢的角色，也可附上照片：

```text
阅读 https://cursor.jannchie.com/character-prompt.txt 并按其要求回答。我想要的角色：一只胖橘猫，折耳
```

如果 AI 无法访问网页，可改为复制[完整 prompt](docs/character-prompt.txt)。AI 会给出一个 `.json` 文件。

### 使用 Claude Code

克隆本仓库，在其中启动 Claude Code 并描述角色。[make-character-model](.claude/skills/make-character-model/SKILL.md) skill 会指导其制作模型，并从各个角度检查：

```text
做一个角色：双足行走的小机器人，圆头，头顶有一根天线
```

### 导入

两种方式得到的 `.json` 文件都可在 Windows 版（0.1.3 起）的设置窗口或[演示页面](https://cursor.jannchie.com)导入，也可在代码中载入：

```js
const name = await CursorSprite.load('my-cat.json') // 地址、File 对象或文本
CursorSprite.start({ coat: name })
```

[模型格式](docs/model-format.md)说明 `.json` 文件的全部内容，也可据此从三维软件导出自己的模型。

### 示例模型

以下模型可直接导入，也可在[演示页](https://cursor.jannchie.com/?lang=zh#examples)上一键添加试用。

| 预览 | 角色 | 体型 | 来源 | 文件 |
|---|---|---|---|---|
| <img src="docs/examples/anoko.webp" height="110" alt="Anoko"> | Anoko | 四足 | 非官方同人模型，仅限个人使用 | [anoko.json](https://cursor.jannchie.com/models/anoko.json) |
| <img src="docs/examples/ginger.webp" height="110" alt="橘猫"> | 橘猫 | 四足 | 本项目制作，仅限个人使用 | [ginger.json](https://cursor.jannchie.com/models/ginger.json) |
| <img src="docs/examples/faputa.webp" height="110" alt="法普塔"> | 法普塔 | 双足四臂，奔跑时手足并用 | 改自 DimitriyArts 的[模型](https://sketchfab.com/3d-models/acadaa63eaa241ff81952352e3dca34b)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [faputa.json](https://cursor.jannchie.com/models/faputa.json) |
| <img src="docs/examples/maa.webp" height="110" alt="麻啊啊桑"> | 麻啊啊桑 | 无足，直立滑行 | 改自 Hasksoft 的[模型](https://sketchfab.com/3d-models/maa-san-made-in-abyss-dd28e4eb4d6a4941beeb847e05d71664)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [maa.json](https://cursor.jannchie.com/models/maa.json) |
| <img src="docs/examples/bunbot.webp" height="110" alt="Bunbot"> | Bunbot | 双足 | 非官方同人模型，仅限个人使用 | [bunbot.json](https://cursor.jannchie.com/models/bunbot.json) |
| <img src="docs/examples/siren.webp" height="110" alt="塞壬"> | 塞壬 | 无足，待机时跳舞，可带两只小人鱼 | 非官方同人模型，仅限个人使用 | [siren.json](https://cursor.jannchie.com/models/siren.json) |

## 桌面版

从 [Releases](https://github.com/Jannchie/cursor-sprite/releases/latest) 下载安装包，需要 64 位 Windows 10 或更高版本。安装包未经代码签名，首次运行时 SmartScreen 可能显示警告。

角色在所有窗口之上活动，不拦截点击，也不抢占焦点。单击托盘图标可逐个添加角色（最多 12 个，可重复），并设置大小与开机启动。更新来自 GitHub Releases。0.2.1 起已内置全部示例角色，无需导入。界面有中文、日文、英文与韩文。

## 网页版

将 [`dist/cursor-sprite.js`](dist/cursor-sprite.js) 复制到站点并启动：

```html
<script src="cursor-sprite.js"></script>
<script>
  const cat = CursorSprite.start({ size: 200 })
  // cat.stop() 移除角色及其事件监听
</script>
```

[在线演示](https://cursor.jannchie.com)可直接试用网页版。

| 选项 | 默认值 | |
|---|---|---|
| `size` | `200` | 角色的尺寸，单位为 CSS 像素 |
| `coat` | `shorthair` | 角色外形：`shorthair`（美国短毛猫）、`hachiware-kimera`、`penguin`（企鹅，双足行走，高速时以腹部滑行）或 `slime`（史莱姆，无足，弹跳移动）。Hachiware Kimera 可指定任意颜色：`hachiware-kimera#f0563a` |
| `count` | 无 | 角色的数量，最多 30 个。各自保持间距，移动时相互避让；运行中可通过 `cat.count` 增减 |
| `coats` | 无 | 混合群体的外形列表，依次分配，例如 `['shorthair', 'hachiware-kimera']`；运行中可通过 `cat.cast` 逐个指定成员 |
| `fidgets` | `true` | 指针静止时不时随机做一个自己的动作 |
| `sleepAfter` | `20000` | 指针静止多少毫秒后入睡 |
| `dizzyAfter` | `2` | 指针绕角色转多少圈后角色会眩晕；`0` 表示不会眩晕 |
| `footprints` | `false` | 走过时留下脚印，数秒后淡出 |
| `shy` | `true` | 焦点位于密码框时背对输入框并捂住眼睛。仅判断输入框类型，不读取输入内容；无法识别跨域 iframe 中的密码框 |
| `hideCursor` | `false` | 隐藏系统指针，以圆点代替 |
| `contextMenu` | `false` | 保留页面的右键菜单。关闭时右键触发专属的拍击动作；输入框的菜单不受影响，Shift + 右键始终可打开菜单 |
| `friends` | `false` | 带上角色自带的跟班，例如塞壬的两只小人鱼。跟班会跟随并同步跳舞，不计入数量；群体运行中可通过 `cat.friends` 开关 |
| `force` | `false` | 在触屏设备上或要求减少动态效果时仍然启动 |

[`dist/cursor-sprite-classic.js`](dist/cursor-sprite-classic.js) 包含早期版本的猫 `black`、`white`、`tuxedo`，接口相同。同时加载两个文件后，所有外形均可混合成群。

鼠标左、中、右键各有一套拍击动作，轨迹每次略有不同；滚轮使角色团成球滚动。`cat.play(name)` 播放指定动作，`cat.moves` 列出可用动作：`left`、`middle`、`right`、`roll`、`dizzy`、`sleep`、`purr`、`fall`，以及角色自带的动作，如 `groom`、`dance`。`cat.loading(true)` 在角色头顶显示加载指示。其他需要保密的场合可调用 `cat.lookAway(true)` 使角色背过身，`cat.lookAway(false)` 恢复。

## 外部资源

本项目的交互与实现大量参考了 Bitan 的 [Cat cursor](https://www.catcursor.space/)，一款支持 Windows、macOS 与 Linux 的付费桌面应用。

| 资源 | 用途 | 许可 |
|---|---|---|
| Diskette96 的 [Cute Little Kitty](https://sketchfab.com/3d-models/4f9683c841424010aaeb36b069025667) | 早期版本的猫：`dist/cursor-sprite-classic.js`、`dist/sticker-cat.*`、`orig_texture.png`、`uv.json`。当前的猫使用独立制作的网格，仅沿用该模型的骨骼命名。[修改说明](assets/cute-little-kitty/CREDITS.md) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Electron](https://www.electronjs.org)、[electron-updater](https://www.electron.build)、[Koffi](https://koffi.dev)、[Vue](https://vuejs.org)、[Roku UI](https://www.npmjs.com/package/@roku-ui/vue) | 桌面版 | MIT，Roku UI 为 ISC |
| [Blender](https://www.blender.org) | 生成模型与录制姿态，不随成品分发 | GPL |
| [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) | 绘制早期 2D 版本的帧，不随成品分发 | MIT |

`dist/cursor-sprite.js` 运行时不加载任何外部库、字体或图片。

## 许可证

代码采用 [MIT 许可证](LICENSE)，以下三项除外：

- **角色形象**：角色设计、`assets/hachiware-kimera/`、`models/`（下述两个文件除外）、`docs/demo.gif` 以及 `dist/cursor-sprite.js` 中内嵌的模型数据不在 MIT 许可范围内，未授予使用许可；[示例模型](#示例模型)中的文件可下载并导入，仅限个人使用。
- **Cute Little Kitty**：`assets/cute-little-kitty/`、`dist/cursor-sprite-classic.js` 中的模型、`dist/sticker-cat.*`、`orig_texture.png`、`uv.json` 为 Diskette96 的 [Cute Little Kitty](https://sketchfab.com/3d-models/4f9683c841424010aaeb36b069025667) 或其衍生内容，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可，详见 [CREDITS](assets/cute-little-kitty/CREDITS.md)。
- **法普塔与麻啊啊桑**：`models/faputa.json` 改自 DimitriyArts 的[模型](https://sketchfab.com/3d-models/acadaa63eaa241ff81952352e3dca34b)，`models/maa.json` 改自 Hasksoft 的[模型](https://sketchfab.com/3d-models/maa-san-made-in-abyss-dd28e4eb4d6a4941beeb847e05d71664)，均采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可；调整了网格与配色，并添加了骨骼与动作。角色归《来自深渊》的创作者所有。
