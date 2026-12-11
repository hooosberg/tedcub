<div align="center">
  <img src="./docs/assets/tedcub-icon.png" alt="Tedcub 图标" width="112" height="112" />
  <h1>Tedcub</h1>
  <p><strong>内置免费模型聚合框架 + 自带 AI 的本地优先 SOP 桌面聊天 OS — <a href="https://github.com/hooosberg/SOP.md">SOP.md</a> 开源协议的旗舰参考实例</strong></p>
  <p>
    <a href="https://github.com/hooosberg/tedcub/releases/latest"><img src="https://img.shields.io/github/v/release/hooosberg/tedcub?label=Release&color=111827" alt="最新版本" /></a>
    <a href="https://github.com/hooosberg/tedcub/releases/latest/download/Tedcub-macOS.dmg"><img src="https://img.shields.io/badge/macOS-下载%20DMG-0ea5e9?logo=apple&logoColor=white" alt="下载 macOS DMG" /></a>
    <a href="./shells/windows/README.md"><img src="https://img.shields.io/badge/Windows%2010%2F11-原生%20WebView2-2563eb?logo=windows&logoColor=white" alt="Windows 10/11 原生 WebView2" /></a>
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
> **[SOP.md](https://github.com/hooosberg/SOP.md)** 定义了面向多步 AI Agent 协作的纯文本工作流契约、时间衰减痕量避坑路由（`trails.log`）与跨会话断点状态（`run.yaml`）；**Tedcub** 则是将这套协议直接落地为**人人开箱可用的桌面聊天工作台**——内置免费模型聚合保底框架、多智能体像素群聊、分段长记忆与按房权限闸门，打开就像微信一样顺手。

---

## 核心功能模块

| 功能模块 | Tedcub 的核心能力与痛点解决 |
| :--- | :--- |
| **内置免费模型聚合器 & 刚性保底链** | **没有付费订阅也能直接开聊**。内置 **9Router → ZenGate** 双路零成本在线免费聚合保底链（按实盘推理质量优选免费模型），支持在线故障自动接力代答、受管服务自动清理，以及**全局至少保留 1 个可用 AI** 的刚性防死锁保护。 |
| **四象限模块化按房自由路由** | 清晰划分 **免费保底模型（`9Router` / `ZenGate`）**、**本机外接 CLI（`Antigravity agy` 20 模型含 `xhigh` / `Claude Code` / `Codex` / `OpenCode`，开启前自动体检）**、**独立模型 API** 与 **离线本地模型（纯 CLI 懒启停 `Ollama`，专供断网场景且不混入在线保底）**。每个聊天窗独立热切「模块 + 模型」，多房并发互不串流。 |
| **10 秒单按钮自驱动引导 + 单页管控** | 欢迎页点击 **「一键自动配置并启动」** 即可自动扫描本机 CLI、配通 **9Router → ZenGate** 免费保底链并输出实时终端进度；所有模型开关、体检与复制运维提示词收敛于极简单页 **「模型与上下文」**。 |
| **多角色像素群聊 + 任务脑图 + DAG 并发** | 对话中随时拉起像素头像 AI 搭档群聊分工，右侧任务脑图实时呈现待命 / 运行 / 完成状态；支持无依赖步骤 **DAG 并发波次执行**、中途暂停、插话纠偏与断点续传，绝不推倒重来。 |
| **省流长记忆引擎 & 零浪费跨聊引用** | **60k/90k U 型切段** + 字节冻结 System 前缀（KV 缓存命中 **87%–88.4%**、未缓存输入直降 **86%**）+ **0ms 交接棒** + **三档工具按需加载**（聊天态 Schema **-71%**）。高置信度话题守卫防止闲聊乱塞上下文，需要时支持 AI **按需查近聊目录**或由你 **`@搭档` / `@群聊`** 秒级带入进度摘要。 |
| **按房安全授权 · 双模定时 · 单房防休眠** | 首次安装默认收紧为安全**「只读观察」**，聊天框旁直连三档权限胶囊与独立目录授权；内置 SQLite 持久化**双模定时插件**（0 Token 消耗通知 vs 自动唤醒执行 + 禅意提示音）；对话右上角支持**单房防休眠开关**（macOS `caffeinate -i` / Windows `SetThreadExecutionState`，任务结束自动复位）；外接插件（如 macOS 专属 **iOS 模拟器**）按需安装、关闭标签停服归零。 |
| **SOP.md 原生内核 & 沉浸阅读体验** | 原生内嵌 **[SOP.md](https://github.com/hooosberg/SOP.md)**（`sop-md`），搭配全宽对称正文、Markdown 内嵌图片与窄栏高清视频预览、内置零隐私 `app-screenshot-studio` 截屏技能及本机 SQLite 存档与回收站恢复。 |

<details>
<summary><strong>近期重要版本演进（v0.1.1 – v0.1.14）</strong></summary>

- **v0.1.14 — 多阶段通道探活熔断、流式断点无缝还原与六层架构检视器**：将单一超时切模型升级为行业标准多阶段连通性探活与熔断健康引擎（`healthy` / `flaky` / `cooling` / `unavailable`，支持多轮退避重试与半开复检，避免上游短期波动误切模型），并在模型设置页新增一键通道健康评估；新增轻量 SQLite 流式轮次断点落盘（`inflight-recovery`），切房或刷新重连秒级还原已输出正文与思考瀑布流（不再从头重播）；精修执行态分类避免探活/工具自愈被误报为异常；重构插件与架构面板对齐 Tedcub 六层拓扑；校准 `@` 提及置顶与实时运行态排序。

- **v0.1.13 — PDF 自适应预览、MCP 排障增强、切段防误触发与本地安全加固**：新增基于 `pdfjs-dist` 的右侧分栏/全屏自适应最大宽度 PDF 预览器；补全 `tedcub-memory` MCP 多别名容错（`tedcub_register_asset` 等）、`file://` + `#L行号` 路径兼容与 `tool-errors.jsonl` 诊断过滤面板；加固外接 CLI 累计流量水位归一化与禁用 `/compact` 提示规则；优化侧栏置顶折叠与运行态排序；默认锁定 `127.0.0.1` 回环监听、限制本机 CORS 并扩充敏感密钥路径拦截。

- **v0.1.12 — 预编译低功耗内核、macOS 原生音频桥接、关于页更新与群聊 `@` 智能统筹**：后端预编译为单文件 `dist/server.mjs`（去除常驻 `tsx` / `esbuild` 空转进程、核心内存直降 47.7%、闲置零周期唤醒），收紧 `agy acp` 守护池（75s / 1 进程 + 休眠前清理）并解除 `coreaudiod` 防休眠锁与后台零帧降频；新增 macOS 原生 `NSSound` 提示音桥接、HTTP `206` Range 音频流与 WebAudio 停滞自愈；重构关于页内联检查更新与左下角更新红点；建群列表对齐聊天热度排序、打通轻量聚合群解散原位回归、`@` 默认多选（单选粘性 / 多选一次性释放）与 `@所有人` 单线主控三态自决（直答 / 聚焦 `tedcub-review` 会审+主控汇报 / `tedcub-squad` 任务脑图）。
- **v0.1.11 — 四象限模型分类校准**：将 **Ollama** 明确移出自动保底池，划归独立 **「离线本地模型」** 分区，避免本地小模型在有网环境下抢占 **9Router → ZenGate** 在线保底链。
- **v0.1.10 — 模块化按房路由、按房授权、防休眠开关与外接 iOS 插件**：上线按房独立「模块 + 模型」路由与单页「模型与上下文」；新增外接 CLI 开启前体检、多跳在线代答、全局至少保留 1 个可用 AI 保护；默认权限收紧为 `readonly` 并接入输入框旁三档权限胶囊；新增单对话右上角防休眠自动复位开关（`caffeinate -i`）、外接按需 `ios-simulator` 插件、`agy` 20 模型全集（含 `xhigh`）与刷新重连最新回复同步。
- **v0.1.9 — 内置免费聚合器与单按钮 Auto-Bootstrap**：接入 **9Router** 作为首选免费本地聚合器，串联 **ZenGate** 双路免费兜底；落地 **Ollama** 纯 CLI 按需懒启停（闲置零功耗、自动过滤失效模型、输入框原生 `ollama pull`）与单按钮自动引导面板。
- **v0.1.7 – v0.1.8 — 双模定时插件、法器提示音与桌面工作台精修**：新增 SQLite 持久化定时调度（`once`/`interval`/`cron`，区分零消耗通知与唤醒执行）、CC0 禅意法器提示音、CJK 中文全角标点加粗补全、拖放路径直传、紧凑缩略图及窄栏自研视频控制条。
- **v0.1.5 – v0.1.6 — 内核运行指纹平滑重启与截屏技能**：新增 `/api/health` 旧核空闲自动重启与零隐私 `app-screenshot-studio` 截屏技能，优化删除安全策略精准度。
- **v0.1.1 – v0.1.4 — 通用黑盒省流、DAG 波次与按需跨聊**：落地 60k/90k 切段与冻结 System 前缀（KV 缓存命中 87%–88.4%）、三档工具按需加载（-71%）、DAG 并发波次、`@群聊` 实时进度引用与全宽对称排版。

</details>

---

## 界面实拍预览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/showcase-avatars-sidebar.png" alt="多角色像素头像通讯录与群聊列表" /><br />
      <sub><strong>1. 缤纷像素小头像搭档与群聊</strong> — 按任务自动生成专属像素队友，群内临时角色与外层通讯录分层管理不爆炸。</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/welcome-zh-fallback.png" alt="一键自动引导与内置免费模型聚合器" /><br />
      <sub><strong>2. 一键自动配置 + 内置免费聚合器</strong> — 自动扫描本机 CLI 并串联 <strong>9Router → ZenGate</strong> 免费模型保底链，零会员费也能开箱就聊。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/dmg-installer.png" alt="Tedcub macOS 精装 DMG 安装窗口" /><br />
      <sub><strong>3. 精装 macOS 银色安装盘</strong> — 安装盘图标与 <code>Tedcub.app</code> 本体清晰区分，拖入 Applications 即完成安装。</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/welcome-prompt-en.png" alt="单页模型管控与 AI 运维提示词" /><br />
      <sub><strong>4. 单页模块化管控 & 外部 AI 运维</strong> — 四类通道一目了然，随时按房切模型，或复制一行提示词交给外部 AI 安装插件与升级。</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="./docs/assets/windows-desktop-preview.png" alt="Tedcub Windows 11 原生 WebView2 桌面端实拍" width="760" /><br />
      <sub><strong>5. Windows 10/11 原生 WebView2 桌面端</strong> — 轻量原生 <code>Tedcub.exe</code>，支持解压即用便携包，像素搭档与原生标题栏开箱即顺手。</sub>
    </td>
  </tr>
</table>

---

## 10 秒快速上手（macOS & Windows）

1. **前置条件**：电脑已安装 **Node.js 22+**（macOS 自动兼容 Homebrew / `nvm` / `volta` / `fnm` / `mise` / `asdf`；Windows 支持官方安装包 / `winget` / `nvm-windows` / `volta`，并复用系统内置 **Microsoft Edge WebView2 Runtime**）。**即使暂时没有购买任何付费 AI 会员也能直接使用**；如果已有 `Antigravity`、`Claude Code`、`Codex`、`OpenCode`、独立 API 或离线 `Ollama CLI`，同样可一键接管。
2. **安装打开**：
   - **macOS**：下载 [**`Tedcub-macOS.dmg`**](https://github.com/hooosberg/tedcub/releases/latest)，打开银色 **Tedcub** 安装盘，将 **Tedcub** 拖入 **Applications** 并启动（右上角可一键切换 **EN / 中文**）。
   - **Windows 10/11**：克隆仓库后执行 `npm install` 与 `npm run desktop:windows`，即可编译并启动轻量原生 WebView2 桌面端（`dist\windows\Tedcub.exe`，无需安装 Visual Studio / .NET SDK，无 Electron 体积负担）。详见 [shells/windows/README.md](./shells/windows/README.md)。
3. **一键自动配置并启动**：点击欢迎页的 **「一键自动配置并启动」**，Tedcub 会实时输出终端进度并自动完成：
   - 扫描本机已登录的外接 CLI（`agy` / `claude` / `codex` / `opencode`）免密钥直连；
   - 串联内置 **9Router → ZenGate** 双路免费在线聚合保底链，保证零花费也能稳定开聊；
   - 零功耗顺带探测本机是否已备好离线 **Ollama CLI**（断网专用，不混入在线保底）。
4. **按房热切与日常调节**：在聊天框左下角即可按当前房间独立切换 **模块 + 模型** 与 **只读 / 询问 / 全自动** 三档权限；打开极简单页 **「设置 → 模型与上下文」** 即可开关通道、一键体检或复制运维提示词。

---

## 与 SOP.md 的生态关系与架构

```mermaid
flowchart LR
    U["用户（桌面聊天界面）"] <--> TC["Tedcub 桌面操作系统<br/>按房路由 · 像素群聊 · 任务脑图"]
    TC <--> SK["SOP.md 底层协议内核<br/>github.com/hooosberg/SOP.md<br/>稀疏激活 · trails.log · run.yaml"]
    TC <--> PI["Pi Agent Core + 按房权限闸门<br/>SQLite 存档 · 分段交接棒 · 只读默认"]
    PI <--> AI["四象限 AI 引擎<br/>9Router · ZenGate · agy/claude/codex/opencode · API · Ollama（离线）"]
```

### 极简主干源码结构

```
packages/
├── sop-kernel/        # 本地 SQLite 聊天库、60k/90k 无损切段、定时存储、全文检索与 SOP.md 内核
├── harness-auth/      # 按房与全局统一工具授权闸门（首次默认安全只读）
├── provider-plugins/  # 四象限模块化模型注册表（9Router / ZenGate / 外接 CLI / 独立 API / Ollama 离线）
├── harness-pi/        # Pi Agent Core 运行时、Auto-Bootstrap、多跳保底路由、懒启停与按需插件
├── server/            # 本地 Hono HTTP/SSE 服务、定时执行器、SleepGuard 防休眠与 /api/mcp 桥接
└── web-chat/          # React + Tailwind + Radix UI 中英双语桌面端、任务脑图与右侧插件宿主
shells/
├── macos/             # 原生 Swift WKWebView 轻量壳、自动更新器与银色安装盘 DMG 打包脚本
└── windows/           # 原生 WebView2 轻量桌面壳（Tedcub.exe）与 PowerShell 一键构建脚本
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

# 构建并启动 Windows 原生 WebView2 桌面端，或打包可分发便携压缩包（Tedcub-Windows-x64.zip）
npm run build:windows:app
npm run desktop:windows
npm run package:windows:zip
```

---

## 相关生态与开源协议

- **底层协议仓库**：[**SOP.md**](https://github.com/hooosberg/SOP.md) — 为 Tedcub 提供工作流契约、时间衰减避坑路由（`trails.log`）与断点续跑规范的底层开源协议。
- **开源协议**：本项目采用 [MIT 协议](./LICENSE) 开源。
- **鸣谢清单**：完整第三方开源组件与许可证请查阅 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)（包含 Pi Agent Core、SOP.md、DiceBear Pixel Art 像素头像、Hono、React、Radix UI、Tailwind CSS、Lucide 等）。
