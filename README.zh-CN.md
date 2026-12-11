<div align="center">
  <img src="./docs/assets/tedcub-icon.png" alt="Tedcub 图标" width="112" height="112" />
  <h1>Tedcub</h1>
  <p><strong>自带 AI 的本地优先 SOP 原生桌面聊天操作系统 — <a href="https://github.com/hooosberg/SOP.md">SOP.md</a> 开源协议的旗舰参考实例</strong></p>
  <p>
    <a href="https://github.com/hooosberg/tedcub/releases/latest"><img src="https://img.shields.io/github/v/release/hooosberg/tedcub?label=Release&color=111827" alt="最新版本" /></a>
    <a href="https://github.com/hooosberg/tedcub/releases/latest/download/Tedcub-macOS.dmg"><img src="https://img.shields.io/badge/macOS-下载%20DMG-0ea5e9?logo=apple&logoColor=white" alt="下载 macOS DMG" /></a>
    <a href="https://github.com/hooosberg/SOP.md"><img src="https://img.shields.io/badge/底层协议-SOP.md%20v0.3-10b981" alt="底层协议 SOP.md" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-555555" alt="MIT 开源协议" /></a>
    <img src="https://img.shields.io/badge/双语界面-EN%20%7C%20%E4%B8%AD%E6%96%87-6366f1" alt="中英双语" />
  </p>
  <p>
    <a href="./README.md">English</a> ·
    <strong>简体中文</strong> ·
    <a href="https://github.com/hooosberg/tedcub/releases/latest">下载 macOS 安装包</a> ·
    <a href="https://github.com/hooosberg/SOP.md">SOP.md 底层协议仓</a> ·
    <a href="./THIRD_PARTY_NOTICES.md">第三方开源鸣谢</a>
  </p>
</div>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/hero-squad-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/hero-squad-light.png" />
    <img src="./docs/assets/hero-squad-light.png" alt="Tedcub 多角色像素头像群聊与实时任务脑图" width="940" />
  </picture>
</p>

> **为什么是 [SOP.md](https://github.com/hooosberg/SOP.md) 的参考实例？**
> **[SOP.md](https://github.com/hooosberg/SOP.md)** 定义了面向多步 AI Agent 协作的纯文本工作流契约、时间衰减痕量避坑路由（`trails.log`）与跨会话断点状态（`run.yaml`）；**Tedcub** 则是将这套协议直接落地为**人人开箱可用的桌面聊天工作台**——把多智能体群聊流水线、任务脑图、分段长记忆与本地权限闸门做成微信般顺手的日常交互。

---

## 核心特色

| 核心能力 | Tedcub 解决了什么痛点 |
| :--- | :--- |
| **10 秒单按钮自驱动配对（小白友好）** | **不绑定任何收费模型**。欢迎页一键「自动配置并启动」，自动探测本机 CLI 并串联 **9Router → ZenGate** 双路免费保底链，附实时终端日志；后期换模型、装插件、查更新同样一条提示词搞定。 |
| **四类模块化自由桥接** | 清晰划分 **免费保底（9Router / ZenGate）**、**外接 CLI（Antigravity `agy` 20 模型含 `xhigh` / Claude Code / Codex / OpenCode）**、**独立 API** 与 **离线本地模型（纯 CLI 懒启停 Ollama）**，支持按对话独立「模块 + 模型」热切。 |
| **多角色群聊流水线 + 任务脑图** | 聊天中随时拉群分工，右侧任务脑图实时呈现每个角色的待命 / 执行中 / 完成状态；支持无依赖步骤 **DAG 并发波次执行**，以及中途暂停、插话纠偏与断点续传，绝不推倒重来。 |
| **极致省 Token 分段记忆与缓存架构** | 六通道统一黑盒 **60k/90k U 型甜点区切段** + 字节冻结 System 前缀，跨轮 KV 缓存命中率达 **87%–88.4%**（未缓存输入直降 **86%–88%**、稳态追问提速 **67%**）；搭配 **0ms 结构化交接棒**、**三档工具按需加载**（聊天 3 / 工作 11 / 完整 17 个工具，聊天态 Schema 缩减 **71%**）与本机 SQLite 完整存档及回收站恢复。 |
| **零浪费跨聊感知与 `@` 随手引用** | **平时闲聊零多余 Token 开销**：高置信度话题守卫拦截无意义的跨窗噪音注入；当你需要关联隔壁窗口时，AI 可按需调取近聊目录（`get_hot_context` + `query_chat_dataset`）精准翻查，或由你输入 **`@搭档`** / **`@群聊`** 一秒带入实时进度与轻量摘要，无需来回复制粘贴。 |
| **沉浸式对称阅读与草稿隔离** | 全宽对称 AI 正文排版、Markdown 内嵌本地图片与产物直出预览、丝滑流式瀑布渲染、会话持久改名，以及各房间独立草稿隔离不串稿。 |
| **原生嵌入 SOP.md 内核** | 直接内嵌 **[SOP.md](https://github.com/hooosberg/SOP.md)**（`sop-md`），把稀疏工作流激活、`trails.log` 避坑记忆与断点续跑融入每一次对话协作。 |
| **100% 本地优先 + 显式权限闸门** | 无云端账号、无广告追踪；涉及高危文件修改或终端命令时自动弹出本地授权审批闸门，不静默越权执行。 |

<details>
<summary><strong>近期核心优化演进（v0.1.1 – v0.1.11）</strong></summary>

- **v0.1.11 — 四象限模型分类校准（离线 Ollama 移出保底池）**：明确区分「免费保底模型（`9Router` / `ZenGate`）」「本机外接 CLI」「独立 API」与「离线本地模型（`Ollama`）」四类；将 Ollama 从自动保底链、手动置顶保底与首次自驱动自动安装中彻底移出，仅作为断网/离线专用模型按需使用，在线故障代答严格在可靠免费通道与在线模块间流转。
- **v0.1.10 — 模块化按房路由、按房独立授权、防休眠开关、外接插件与刷新重连修复**：上线可开关模块化模型通道与按房间独立「模块 + 模型」路由，「模型与上下文」收口为单页；新增外接 CLI 开启事前门禁、多跳自动代答、全局至少保留 1 个可用 AI 的刚性保底算法与受管常驻进程自动回收；首次安装默认权限收紧为「只读观察」，模型旁接入三档权限胶囊与按房持久化 `RoomAuthModal`（macOS 权限检测迁入「通用」）；新增单对话右上角防休眠开关（`caffeinate -i` 单次任务自动复位）；支持外接按需 `ios-simulator` 插件（关闭标签停服归零）；补齐 `agy` 20 模型全集（含 `xhigh`）、消除窗口缩放首帧闪烁，并根治刷新重连时「AI 已跑完不显示最新回复」竞态（`recentlyFinishedRoomIds` + `no-store`）。
- **v0.1.9 — 三层免费循环保底、Ollama 纯 CLI 懒启停与单按钮一键引导**：接入本地免费聚合首选通道 **9Router**（构建 `9Router → ZenGate → Ollama` 循环兜底），落地 **Ollama** 纯 CLI 按需懒启停（闲置零功耗、自动过滤退役 `:cloud` 模型、输入框原生 `ollama pull`），并将欢迎页升级为带实时终端进度日志的单按钮 **AutoBootstrap** 引导。
- **v0.1.8 — 定时任务卡片布局、单链接收口与防溢出精修**：移除定时卡片第二行重复角色名、在收缩与展开两态底部统一保留单个角色/会话直达跳转链接，修复长 URL 等无空格正文超出卡片框问题（`[overflow-wrap:anywhere]`），并将展开/收起按钮统一为上下箭头。

- **v0.1.7 — 双模定时调度插件、法器提示音、全量 CJK Markdown 与工作台交互精修**：新增 SQLite 持久化双模 `scheduler` 插件（支持 `once`/`interval`/`cron`、零消耗 `notify` 与唤醒 `execute` 分离及执行后自动清理），内置 CC0 1.0 禅意法器/极简提示音与双场景独立选声；用户气泡全量接入 Markdown 并补齐 `remarkCjkBoldFallback` 修复中文全角标点旁 `**加粗**` 失效；支持 macOS 拖放直传轻量本机路径、聊天流图片紧凑可点击缩略图、自研窄栏高清 `VideoPreviewPlayer` 进度控制条，以及保留工作台与 Chrome 式贴底接缝顶栏单行对齐。
- **v0.1.6 — 内核运行指纹与升级自动平滑重启**：为 `/api/health` 新增 `runtime` 指纹（`pid`、`startedAtMs`、`codeMtimeMs`、`activeTurnCount`），并在 macOS 原生壳层 `ensureCoreAndLoad` 实现旧版/源码更新自动探测与空闲期平滑重启，杜绝升级后旧进程驻留导致的配置漂移，同时绝不打断正在运行的对话。
- **v0.1.5 — 内置截屏教程技能、精准防误删策略与降噪执行追踪**：内置零隐私 `app-screenshot-studio` 技能包（支持 Retina/1x 动态缩放的鼠标教程自动化），配套只读技能白名单隔离与 KV 缓存友好的约 40-token 轻索引；修复 `rm -rf /*` 与 `rm -rf ~*` 通配符误伤合法临时目录的问题（仅拦截真正根目录/主目录级毁灭删除）；消除常规“文件不存在”探测导致的刺眼红色「异常」误报；并增强 Markdown 与产物抽屉内联 HTML 及相对路径图片预览。

- **v0.1.4 — 按需跨聊检索、`@群聊` 引用与零闲聊开销**：在 `get_hot_context` 中加入按最近活跃时间排序的 `recentChats` 邻近会话目录（平时 0 额外 Token 占用，需要时 AI 自主翻查），新增 **`@群聊`** 实时进度与摘要接入、高置信度话题守卫（清除噪音分词误召回并过滤短口头确认词防主题覆盖）及会话持久重命名。
- **v0.1.3 — 全宽对称阅读、内嵌本地图片与房间草稿隔离**：升级 AI 回复全宽对称排版，支持 Markdown 内直接预览本机产物图片，并实现各会话输入框草稿独立隔离。
- **v0.1.2 — 通用黑盒省 Token 优化与 DAG 并发波次**：落地六路统一的 60k/90k 切段与冻结 System 前缀（KV 缓存命中 87%–88.4%）、0ms 结构化交接棒、三档工具按需加载（聊天态 Schema -71%）及群聊无依赖步骤 `dependsOn` 并行波次。
- **v0.1.1 — 流式瀑布与 Markdown 渲染提速**：优化高频吐字阶段的增量渲染与执行时间线抖动，长回复照样跟手流畅。

</details>

---

## 界面实拍预览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/showcase-avatars-sidebar.png" alt="多角色像素头像通讯录与群聊列表" /><br />
      <sub><strong>1. 缤纷像素小头像搭档与群聊</strong> — 每个人都有专属像素形象，群内临时角色与外层通讯录分层管理不爆炸。</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/welcome-zh-fallback.png" alt="一键中文切换与 WorkBuddy ZenGate 保底引导" /><br />
      <sub><strong>2. 10 秒零配置配对（含中文 & ZenGate 保底）</strong> — 无 CLI 端口的宿主机 AI 自动降级 ZenGate 或本地 Ollama 保底。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/dmg-installer.png" alt="Tedcub macOS 精装 DMG 安装窗口" /><br />
      <sub><strong>3. 精装 macOS 银色安装盘</strong> — 安装盘图标与 <code>Tedcub.app</code> 本体清晰区分，拖入 Applications 即完成安装。</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/welcome-prompt-en.png" alt="零按钮后期运维提示词" /><br />
      <sub><strong>4. 后期零按钮运维</strong> — 换模型、装 MCP 插件、查更新全部复制一段提示词交给外部 AI 自动执行。</sub>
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
skills/
└── app-screenshot-studio/ # 内置零隐私 macOS 真机截图与鼠标教程工坊技能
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
- **开源协议**：本项目采用 [MIT 协议](./LICENSE) 开源。
- **鸣谢清单**：完整第三方开源组件与许可证请查阅 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)（包含 Pi Agent Core、SOP.md、DiceBear Pixel Art 像素头像、Hono、React、Radix UI、Tailwind CSS、Lucide 等）。
