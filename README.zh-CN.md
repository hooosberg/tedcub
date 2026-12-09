<div align="center">
  <img src="./docs/assets/tedcub-icon.png" alt="Tedcub 图标" width="112" height="112" />
  <h1>Tedcub</h1>
  <p><strong>自带 AI 的本地优先 SOP 原生桌面聊天操作系统 — <a href="https://github.com/hooosberg/SOP.md">SOP.md</a> 开源协议的旗舰参考实例</strong></p>
  <p>
    <a href="https://github.com/hooosberg/tedcub/releases/latest"><img src="https://img.shields.io/github/v/release/hooosberg/tedcub?label=Release&color=111827" alt="最新版本" /></a>
    <a href="https://github.com/hooosberg/tedcub/releases/download/v0.1.0/Tedcub-macOS.dmg"><img src="https://img.shields.io/badge/macOS-下载%20DMG-0ea5e9?logo=apple&logoColor=white" alt="下载 macOS DMG" /></a>
    <a href="https://github.com/hooosberg/SOP.md"><img src="https://img.shields.io/badge/底层协议-SOP.md%20v0.3-10b981" alt="底层协议 SOP.md" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-555555" alt="MIT 开源协议" /></a>
    <img src="https://img.shields.io/badge/双语界面-EN%20%7C%20%E4%B8%AD%E6%96%87-6366f1" alt="中英双语" />
  </p>
  <p>
    <a href="./README.md">English</a> ·
    <strong>简体中文</strong> ·
    <a href="https://github.com/hooosberg/tedcub/releases/latest">下载 macOS 安装包</a> ·
    <a href="https://github.com/hooosberg/SOP.md">SOP.md 底层协议仓</a> ·
    <a href="https://github.com/hooosberg/NeedleVox-App">轻声说 NeedleVox</a> ·
    <a href="./THIRD_PARTY_NOTICES.md">第三方开源鸣谢</a>
  </p>
</div>

<p align="center">
  <img src="./docs/assets/welcome-zh-fallback.png" alt="Tedcub 中文一键配对与 ZenGate 保底引导" width="920" />
</p>

> **为什么是 [SOP.md](https://github.com/hooosberg/SOP.md) 的参考实例？**
> **[SOP.md](https://github.com/hooosberg/SOP.md)** 定义了面向多步 AI Agent 协作的纯文本工作流契约、时间衰减痕量避坑路由（`trails.log`）与跨会话断点状态（`run.yaml`）；**Tedcub** 则是将这套协议直接落地为**人人开箱可用的桌面聊天工作台**——把多智能体群聊流水线、任务脑图、分段长记忆与本地权限闸门做成微信般顺手的日常交互。

---

## 基于 SOP.md 理论打造 · 底层规范与同源实践

**Tedcub** 并非凭空造轮子，而是严格按照 **[SOP.md](https://github.com/hooosberg/SOP.md)** 的纯文本契约与时间衰减长期记忆哲学做出的桌面实战产品。点击下方图标，可查看驱动本项目的理论地基，以及用同一套长期记忆思路打造的兄弟工具：

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <a href="https://github.com/hooosberg/SOP.md">
        <img src="https://raw.githubusercontent.com/hooosberg/SOP.md/main/docs/assets/sop-md-icon.svg" alt="SOP.md 图标" width="72" height="72" />
      </a><br />
      <strong><a href="https://github.com/hooosberg/SOP.md">SOP.md</a></strong><br />
      <sub>底层理论地基与开源协议</sub><br /><br />
      <sub>驱动 Tedcub 内核的纯文本工作流契约、仅追加半衰期避坑路由（<code>trails.log</code>）与跨会话断点规范（<code>run.yaml</code>），附零依赖 CLI 与 MCP 服务。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <a href="https://github.com/hooosberg/NeedleVox-App">
        <img src="https://raw.githubusercontent.com/hooosberg/NeedleVox-App/main/assets/app-icon.png" alt="轻声说 NeedleVox 图标" width="72" height="72" />
      </a><br />
      <strong><a href="https://github.com/hooosberg/NeedleVox-App">轻声说 NeedleVox</a></strong><br />
      <sub>同源实践 · 4.7 MB Mac 离线语音输入</sub><br /><br />
      <sub>同样基于 <code>SOP.md</code> 长期记忆范式打造的轻量语音工具——用三库分离明文语料与时间衰减分级替代重型本地大模型，仅占 ~20 MB 内存，随时交给外部 AI 进化词库。</sub>
    </td>
  </tr>
</table>

---

## 核心特色

| 核心能力 | Tedcub 解决了什么痛点 |
| :--- | :--- |
| **10 秒零配置配对（小白友好）** | **不绑定任何收费模型**。软件启动后选一下你电脑上已有的 AI 工具，一键复制定向提示词粘贴给它，10 秒自动配通；后期换模型、装插件、查更新同样一条提示词搞定。 |
| **六路自由桥接现有 AI** | 原生直连本机已登录 CLI（**Antigravity `agy`** / **Claude Code `claude`** / **Codex `codex`** / **OpenCode `opencode`**），支持任意 **OpenAI 兼容 API**，无 CLI 工具（WorkBuddy / Cursor / 豆包 / 千问等）自动启用 **ZenGate** 或本地 **Ollama** 保底。 |
| **多角色群聊流水线 + 任务脑图** | 聊天中随时拉群分工，右侧任务脑图实时呈现每个角色的待命 / 执行中 / 完成状态；支持中途随时暂停、插话纠偏、断点续传，绝不推倒重来。 |
| **无损分段记忆与交接棒** | 长对话自动切段并生成结构化交接棒，既保住 KV 缓存不爆上下文，又把全部历史记录、通讯录与回收站完整保存在本机 SQLite 中，支持全文检索与随时恢复。 |
| **原生嵌入 SOP.md 内核** | 直接内嵌 **[SOP.md](https://github.com/hooosberg/SOP.md)**（`sop-md`），把稀疏工作流激活、`trails.log` 避坑记忆与断点续跑融入每一次对话协作。 |
| **100% 本地优先 + 显式权限闸门** | 无云端账号、无广告追踪；涉及高危文件修改或终端命令时自动弹出本地授权审批闸门，不静默越权执行。 |

---

## 界面实拍预览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/dmg-installer.png" alt="Tedcub macOS 精装 DMG 安装窗口" /><br />
      <sub><strong>1. 精装 macOS 安装包</strong> — 银色安装盘图标与 <code>Tedcub.app</code> 本体清晰区分，拖入 Applications 即完成安装。</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/welcome-light-en.png" alt="英文冷启动与中英一键切换" /><br />
      <sub><strong>2. 英文优先 · 中英一键切换</strong> — 实时探测本机已安装 CLI，自动适配 macOS 浅色/深色系统外观。</sub>
    </td>
  </tr>
</table>

---

## 10 秒快速上手（macOS）

1. **前置条件**：电脑已安装 **Node.js 22+**（自动兼容 Homebrew / `nvm` / `volta` / `fnm` / `mise` / `asdf`）以及任意一款外部 AI 工具（Antigravity、Claude Code、Codex、OpenCode、WorkBuddy、Cursor、豆包、通义千问等）。
2. **安装打开**：下载 [**`Tedcub-macOS.dmg`**](https://github.com/hooosberg/tedcub/releases/latest)，打开银色 **Tedcub** 安装盘，将 **Tedcub** 拖入 **Applications** 并启动（欢迎页右上角可一键切 **EN / 中文**）。
3. **粘贴一段提示词自动配通**：选你正在用的 AI 工具，点击 **「一键复制提示词」** 粘贴发给它，它会自动完成：
   - 带 CLI 端口（`agy` / `claude` / `codex` / `opencode`）：免 API 密钥直接配通本机 CLI；
   - 无 CLI 端口且有 API：自动引导配置 OpenAI 兼容 API；
   - 无 CLI 端口且无 API：自动接入 **ZenGate** 或本地 **Ollama**（本地回环免 API Key）保底，保证装完立刻能用；
   - 按需顺手在外部配置推荐 MCP 工具（如 `@playwright/mcp` 浏览器操控、`sop-md` 记忆工具），不污染 Tedcub 源码。
4. **后期免按钮运维**：随时可在 **设置 → 模型与上下文 → AI 一键配对与运维** 复制运维提示词，让外部 AI 帮你换模型、装插件或更新版本。

---

## 与 SOP.md 的生态关系与架构

```mermaid
flowchart LR
    U["用户（桌面聊天界面）"] <--> TC["Tedcub 桌面操作系统<br/>多角色群聊 · 任务脑图 · 断点续传"]
    TC <--> SK["SOP.md 底层协议内核<br/>github.com/hooosberg/SOP.md<br/>稀疏激活 · trails.log · run.yaml"]
    TC <--> PI["Pi Agent Core + 本地权限闸门<br/>SQLite 存档 · 分段交接棒 · 审批隔离"]
    PI <--> AI["你电脑上已有的 AI 大脑<br/>agy · claude · codex · opencode · API · Ollama · ZenGate"]
```

### 极简主干源码结构

```
packages/
├── sop-kernel/        # 本地 SQLite 聊天库、无损分段切段、通讯录与回收站、SOP.md 内核
├── harness-auth/      # 跨平台统一工具授权闸门
├── provider-plugins/  # 六路模型通道注册表（agy / claude / codex / opencode / 独立 API / ZenGate）
├── harness-pi/        # Pi Agent Core 运行时、多 CLI 流式桥接、看门狗与进程树防护
├── server/            # 本地 Hono HTTP/SSE 核心服务 + /api/mcp 桥接 + /api/setup/diagnostics
└── web-chat/          # React + Tailwind + Radix UI 中英双语桌面端与小白配对引导页
shells/
└── macos/             # 原生 Swift WKWebView 轻量壳、自动更新器与银色安装盘 DMG 打包脚本
vendor/
└── sop-md/            # 内置 SOP.md 核心协议（同步自 hooosberg/SOP.md）
```

---

## 从源码构建

需要 **Node.js 22+**。

```bash
npm install
npm run typecheck
npm run test:clis
npm run build:web

# 启动本地开发服务与界面
npm run dev

# 打包独立 macOS 应用与银色安装盘 DMG
npm run build:macos:app
npm run package:macos:dmg
```

---

## 相关生态与开源协议

- **底层协议仓库**：[**SOP.md**](https://github.com/hooosberg/SOP.md) — 为 Tedcub 提供工作流契约、时间衰减避坑路由（`trails.log`）与断点续跑规范的底层开源协议。
- **同源兄弟应用**：[**轻声说 NeedleVox**](https://github.com/hooosberg/NeedleVox-App) — 基于同一套 `SOP.md` 纯文本时间衰减长期记忆哲学打造的 4.7 MB 原生离线 Mac 语音输入工具。
- **开源协议**：本项目采用 [MIT 协议](./LICENSE) 开源。
- **鸣谢清单**：完整第三方开源组件与许可证请查阅 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)（包含 Pi Agent Core、SOP.md、DiceBear Pixel Art 像素头像、Hono、React、Radix UI、Tailwind CSS、Lucide 等）。
