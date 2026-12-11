# Tedcub Windows Native Shell (`shells/windows`)

[English](#english) · [简体中文](#简体中文)

<p align="center">
  <img src="../../docs/assets/windows-desktop-preview.png" alt="Tedcub Windows 11 Native WebView2 Desktop App" width="840" />
</p>

---

<a id="简体中文"></a>
## 简体中文

`shells/windows/` 是与 `shells/macos/`（原生 Swift `WKWebView` 壳）对等的 **Windows 10/11 原生轻量 WebView2 桌面壳**。它直接复用 Windows 内置的 Microsoft Edge WebView2 Runtime 与系统自带 64 位 `.NET Framework` 编译器（`csc.exe`），无需 Electron 体积膨胀，也无需额外安装 Visual Studio 或 .NET SDK。

### 环境要求

- **操作系统**：Windows 10 / Windows 11（64 位 x64）
- **Node.js**：**22+**（内置 `node:sqlite`，支持官方安装包 / `winget` / `nvm-windows` / `volta`）
- **WebView2 Runtime**：Windows 11 默认内置；Windows 10 如缺失可从 [Microsoft Edge WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) 安装

### 快速构建与启动

在仓库根目录执行：

```powershell
# 1. 安装依赖
npm install

# 2. 构建前端、预编译核心服务并生成原生 Windows 桌面程序
npm run build:windows:app

# 或一键构建并立即启动 Tedcub.exe
npm run desktop:windows

# 3. 打包可分发的绿色便携压缩包（dist\windows\Tedcub-Windows-x64.zip，解压后一级目录即 Tedcub.exe）
npm run package:windows:zip
```

构建完成后会在 `dist\windows\` 生成：

- **`Tedcub.exe`**：原生 64 位 Windows 桌面程序（双击即开，自动静默拉起本地核心服务，无终端黑框）
- **`Start-Tedcub-Web.bat`**：浏览器模式快捷启动脚本（自动打开 `http://127.0.0.1:3789/`）

### 原生桌面能力与 Windows 适配亮点

- **原生桥接 (`window.TedcubNativeShell`)**：
  - 原生 Windows 文件夹选择（`pickDirectory`）与多选本地文件（`pickLocalPaths`）
  - 资源管理器定位文件/目录（`revealInFileManager`）
  - 通过 WebView2 `CoreWebView2File` 完整支持本地文件/文件夹拖拽路径直传
  - 监听 Windows 系统深浅色切换并实时同步 Win32 DWM 标题栏深浅色
- **零孤儿进程保障**：
  - 后台静默启动预编译单文件 `packages/server/dist/server.mjs` 并通过 **Win32 Job Object (`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`)** 绑定；无论正常关闭还是任务管理器强杀，内核都会自动回收核心服务及子进程树。
- **跨平台核心适配**：
  - 支持 Windows `PATHEXT`（`.exe` / `.cmd` / `.bat`）自动探测 `agy`（含 `%LOCALAPPDATA%\agy\bin`）、`claude`、`codex`、`opencode`、`9router`、`zen-gate`、`ollama`
  - 单房防休眠通过 Win32 `SetThreadExecutionState` 实现，随父进程退出自动释放
  - 快捷键支持 `Ctrl+,` 快速打开设置窗口，支持 `C:\...` 与 `file:///C:/...` 本地文件预览与跳转

### 环境变量与日志路径

| 环境变量 | 说明 | 默认值 |
| :--- | :--- | :--- |
| `PORT` | 本地核心服务监听端口 | `3789` |
| `TEDCUB_DATA_DIR` | 聊天数据库（SQLite）与附件目录 | `%APPDATA%\Tedcub\data` |
| `TEDCUB_NODE_BIN` | 指定 `node.exe` 绝对路径 | 自动从 `runtime\node.exe` / `PATH` 查找 |
| `TEDCUB_PROTOTYPE_DIR` | 指定 Tedcub 核心目录 | 自动从当前目录或上级目录定位 |
| `TEDCUB_APP_URL` | 自定义加载的 Web 地址（如连 Vite 开发服） | `http://127.0.0.1:<PORT>/` |
| `TEDCUB_DEVTOOLS` | 设为 `1` 开启 WebView2 开发者工具 | 关闭 |

- **核心服务日志**：`%LOCALAPPDATA%\Tedcub\logs\core.log`
- **桌面壳启动日志**：`%LOCALAPPDATA%\Tedcub\logs\shell.log`

### 与 macOS 版的已知差异

- **iOS 模拟器外接插件**：依赖 Apple Xcode / CoreSimulator，在 Windows 上会自动提示仅限 macOS，不影响其他全部功能。
- **macOS TCC 权限引导**：Windows 无 macOS TCC 限制，设置页自动隐藏 macOS 专属权限体检区块。

---

<a id="english"></a>
## English

`shells/windows/` provides a lightweight **native Windows 10/11 WebView2 desktop shell** aligned with `shells/macos/` (Swift `WKWebView`). It reuses the system Microsoft Edge WebView2 Runtime and the built-in 64-bit .NET Framework compiler (`csc.exe`) — no Electron overhead and no Visual Studio or .NET SDK installation required.

### Prerequisites

- **OS**: Windows 10 / Windows 11 (64-bit x64)
- **Node.js**: **22+** (required for built-in `node:sqlite`)
- **WebView2 Runtime**: Pre-installed on Windows 11; available from [Microsoft Edge WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) on Windows 10

### Build & Run

From the repository root:

```powershell
# 1. Install dependencies
npm install

# 2. Build web UI, precompiled server bundle, and native Tedcub.exe
npm run build:windows:app

# Or build and launch immediately
npm run desktop:windows

# 3. Package a standalone portable archive (dist\windows\Tedcub-Windows-x64.zip, Tedcub.exe at top level)
npm run package:windows:zip
```

Build outputs in `dist\windows\`:

- **`Tedcub.exe`**: Native 64-bit Windows desktop app (double-click to launch; starts the local core server silently with no console window)
- **`Start-Tedcub-Web.bat`**: Convenience launcher for browser mode (`http://127.0.0.1:3789/`)

### Native Shell & Windows Capabilities

- **`window.TedcubNativeShell` Bridge**:
  - Native Windows folder picker (`pickDirectory`) and multi-file picker (`pickLocalPaths`)
  - Reveal files/folders in File Explorer (`revealInFileManager`)
  - Native file drag-and-drop local path forwarding via WebView2 `CoreWebView2File`
  - Live Windows light/dark theme detection synced with Win32 DWM titlebar appearance
- **Zero-Orphan Process Lifecycle**:
  - Launches precompiled `packages/server/dist/server.mjs` silently and assigns it to a **Win32 Job Object (`JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`)** so the OS kernel tears down the server process tree automatically on exit or termination.
- **Cross-Platform Core Parity**:
  - `PATHEXT`-aware (`.exe` / `.cmd` / `.bat`) discovery for `agy` (including `%LOCALAPPDATA%\agy\bin`), `claude`, `codex`, `opencode`, `9router`, `zen-gate`, and `ollama`
  - Per-room **Prevent Sleep** via Win32 `SetThreadExecutionState` tied to the parent PID
  - `Ctrl+,` settings shortcut and full Windows drive-letter (`C:\...`, `file:///C:/...`) artifact preview & extraction

### Environment Variables & Logs

| Variable | Purpose | Default |
| :--- | :--- | :--- |
| `PORT` | Local core HTTP/SSE port | `3789` |
| `TEDCUB_DATA_DIR` | Local SQLite DB & uploads directory | `%APPDATA%\Tedcub\data` |
| `TEDCUB_NODE_BIN` | Explicit path to `node.exe` | Auto-detected from `runtime\node.exe` or `PATH` |
| `TEDCUB_PROTOTYPE_DIR` | Explicit Tedcub root directory | Auto-detected relative to `Tedcub.exe` |
| `TEDCUB_APP_URL` | Custom frontend URL (e.g. Vite dev server) | `http://127.0.0.1:<PORT>/` |
| `TEDCUB_DEVTOOLS` | Set to `1` to enable WebView2 DevTools | Disabled |

- **Core server log**: `%LOCALAPPDATA%\Tedcub\logs\core.log`
- **Desktop shell log**: `%LOCALAPPDATA%\Tedcub\logs\shell.log`

### Known Differences from macOS

- **iOS Simulator Plugin**: Requires Apple Xcode / CoreSimulator and is macOS-only; all other Tedcub capabilities run natively on Windows.
- **macOS TCC Privacy Section**: Automatically hidden on Windows since TCC does not apply.
