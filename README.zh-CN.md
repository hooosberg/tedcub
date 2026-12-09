<p align="right"><a href="./README.md">English</a> · <strong>简体中文</strong></p>

# Tedcub

**自带 AI 的 SOP 原生桌面聊天操作系统**，底层基于 [Pi Agent Core](https://github.com/badlogic/pi-mono) 与 [SOP.md](https://github.com/hooosberg/SOP.md) 构建。

Tedcub 本身**不绑定收费模型、数据 100% 本地优先**：所有聊天记录、分段长记忆、通讯录与群聊协作均保存在你本机的 SQLite 数据库中，由你电脑上已有的 AI 工具充当安装官与大脑。

---

## 10 秒零门槛上手（小白友好）

1. **前置条件**：电脑上已有任意一款 AI 工具（Antigravity `agy`、Claude Code `claude`、Codex `codex`、OpenCode `opencode`、WorkBuddy、Cursor、豆包、通义千问等均可）。
2. **安装打开**：双击 `Tedcub-macOS.dmg`，将 **Tedcub** 拖入 **Applications** 并打开（支持欢迎页右上角一键切换 **EN / 中文**）。
3. **复制一段提示词**：在首屏选择你正在用的 AI 工具，点击 **「一键复制提示词」** 粘贴发给它，它会自动完成：
   - 若带 CLI 端口（`agy` / `claude` / `codex` / `opencode`）：免 API 密钥直接配通本机 CLI；
   - 若无 CLI 端口且有 API：自动引导配置 OpenAI 兼容 API；
   - 若无 CLI 端口且无 API：自动启用 **ZenGate 免费本地路由** 或本机 Ollama 保底，确保装完立刻能用；
   - 可选顺手配置外部浏览器操控、桌面操控与 `sop-md` 记忆 MCP 工具（不污染 Tedcub 主干源码）。
4. **后期免配置维护**：随时可在 **设置 → 模型与上下文 → AI 一键配对与运维** 中复制提示词，让外部 AI 帮你换模型、装插件或升级版本。

---

## 极简主干架构

```
packages/
├── sop-kernel/        # 本地 SQLite 聊天库、无损分段切段、通讯录与回收站、SOP.md 内核
├── harness-auth/      # 跨平台统一工具授权闸门
├── provider-plugins/  # 六路模型通道注册表（agy / claude / codex / opencode / 独立 API / ZenGate）
├── harness-pi/        # Pi Agent Core 运行时、多 CLI 流式桥接、看门狗与进程树防护
├── server/            # 本地 Hono HTTP/SSE 核心服务 + /api/mcp 桥接 + /api/setup/diagnostics
└── web-chat/          # React + Tailwind + Radix UI 中英双语桌面端与小白配对引导页
shells/
└── macos/             # 原生 Swift WKWebView 轻量壳、自动更新器与精装 DMG 打包脚本
vendor/
└── sop-md/            # 内置 SOP.md 核心协议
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

# 打包独立 macOS 应用与精装 DMG 安装包
npm run build:macos:app
npm run package:macos:dmg
```

---

## 开源协议与鸣谢

本项目采用 [MIT 协议](./LICENSE) 开源。
完整第三方开源组件与许可证清单请查阅 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)（包含 Pi Agent Core、SOP.md、DiceBear Pixel Art 像素头像、Hono、React、Radix UI、Tailwind CSS、Lucide 等）。
