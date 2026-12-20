# 电脑桌面端 App 使用与打包指南

本工作台支持 **3 种零成本变身电脑桌面 App 的方式**，均保留本地持久记忆、离线可用与独立窗口体验：

---

## 方式一：在线一键安装为桌面 App（PWA · 推荐，Windows / macOS 通用）

1. 用 **Edge** 或 **Chrome** 打开：https://wgaozlvis-ui.github.io/hirekit/
2. 点击顶部栏右侧 **「💻 桌面端」**（或浏览器地址栏右侧的 **「安装应用」** 图标）。
3. 确认安装后，系统会自动在**桌面、任务栏和开始菜单**生成独立应用图标：
   - 无浏览器地址栏、独立窗口运行；
   - 断网也可离线打开使用；
   - 所有招聘数据独立持久化保存。

---

## 方式二：Windows 独立窗口启动器（本地克隆仓库用户）

无需额外安装 Electron，直接调用系统自带 Edge/Chrome 独立应用模式（数据隔离保存在 `%LOCALAPPDATA%\AIRecruitingWorkbench`）：

```bash
# 直接以独立桌面窗口启动
npm run desktop

# 一键在 Windows 桌面生成「HireKit」桌面快捷方式
powershell -ExecutionPolicy Bypass -File desktop/install-shortcut.ps1
```

---

## 方式三：打包独立 `.exe` / `.dmg` 安装包（可选，基于 Tauri / Electron）

如果你需要将应用打包成独立分发安装包给内网离线电脑使用，由于本工作台已编译为**单文件零依赖 `docs/index.html`**，只需将其作为前端静态资源目录（`dist` / `docs`）即可：

- **Tauri（推荐，安装包仅 ~5 MB）**：`npm create tauri-app` 后将 `frontendDist` 指向 `../docs`，运行 `npm run tauri build` 即可产出 `.msi` / `.exe` / `.dmg`。
- **Electron**：新建 `main.js` 调用 `win.loadFile('docs/index.html')`，使用 `electron-builder` 即可打包。
