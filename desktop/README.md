# Cursor Sprite 桌面版

让 `dist/` 里的角色在整个桌面上跟着鼠标跑，支持 Windows，macOS 版还是原型。单击托盘图标打开设置；macOS 上是菜单栏图标，设置在它的菜单里。

```sh
cd desktop
pnpm install
pnpm start      # 运行
pnpm test
pnpm run check  # 检查设置界面是否符合 Roku UI
pnpm run build  # 安装包在 release/
pnpm run build:mac  # 只能在 Mac 上构建
```

角色本身不在这里维护，每次运行和构建都从 `../dist/` 复制 `cursor-sprite.js` 和 `cursor-sprite-classic.js`。`../models/` 里的示例角色也随安装包附带，名单是 `shared/characters.js` 的 `SHIPPED`；用户导入过同一个模型的旧版时，用较新的那个。

- `main/overlay.js`：角色所在的透明窗口，不接收点击，也不抢焦点。只有一个角色时窗口跟着它走，多个时铺满桌面
- `main/win32.js`：读取光标、按键和滚轮，识别全屏程序
- `main/darwin.js`、`main/appkit.js`：同样的事在 macOS 上的做法，不需要任何系统权限。`main/system.js` 按系统选用
- `ui/`：把系统光标转成网页的 pointer 事件，并控制帧率
- `settings/`：设置窗口（Vue、Roku UI）
- `shared/characters.js`：可以设置的项目和取值范围
- `main/update.js`：从 GitHub Release 更新

## 发版

推送 `v1.2.3` 形式的标签，GitHub Actions 会构建并发布 Release，已安装的应用会自动更新。版本号以标签为准。安装包没有代码签名，首次安装时 Windows 可能弹出 SmartScreen 提示。

## macOS

- 还没有签名和公证，也不随标签发布，没有自动更新。自己构建的 .dmg 首次打开会被拦下，要到系统设置的“隐私与安全性”里放行
- 角色不会出现在全屏程序上，那是另一个空间
- 多个角色或带跟班时，只待在领头那只所在的显示器上
- “输入密码时背过身”只知道有人在输入密码，不知道输入框在哪

## 图标

`icon.png` 由 `dist/cursor-sprite-classic.js` 的白猫渲染，模型为 Diskette96 的 [Cute Little Kitty](https://sketchfab.com/3d-models/4f9683c841424010aaeb36b069025667)，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。署名文件随应用安装在 `resources/CREDITS.md`。
