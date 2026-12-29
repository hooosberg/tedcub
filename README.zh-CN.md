<div align="center">
  <img src="./docs/assets/tedcub-icon.png" alt="Tedcub 图标" width="112" height="112" />
  <h1>Tedcub</h1>
  <p><strong>SOP over model：面向 macOS &amp; Windows 的本地优先多搭档桌面工作台</strong></p>
  <p>把你已有的 Claude Code、Codex、OpenCode、Antigravity、Ollama 或任意 API 装进像微信一样直觉的本地聊天台。规则与长期记忆以纯文本 <a href="https://github.com/hooosberg/SOP.md">SOP.md</a> 留在自己硬盘，跨轮 88.4% KV 缓存命中让长任务省下 48%–57% Token；还没买订阅也能用内置测试级免费模型 10 秒试玩。</p>
  <p>
    <a href="https://github.com/hooosberg/tedcub/releases/latest"><img src="https://img.shields.io/github/v/release/hooosberg/tedcub?label=Release&color=111827" alt="最新版本" /></a>
    <a href="https://github.com/hooosberg/tedcub/releases/latest/download/Tedcub-macOS.dmg"><img src="https://img.shields.io/badge/macOS-%E4%B8%8B%E8%BD%BD%20DMG-0ea5e9?logo=apple&logoColor=white" alt="下载 macOS DMG" /></a>
    <a href="https://github.com/hooosberg/tedcub/releases/latest/download/Tedcub-Windows-x64.zip"><img src="https://img.shields.io/badge/Windows%2010%2F11-%E4%B8%8B%E8%BD%BD%20ZIP-2563eb?logo=windows&logoColor=white" alt="下载 Windows x64 便携包" /></a>
    <a href="https://github.com/hooosberg/tedcub/discussions"><img src="https://img.shields.io/badge/%E7%A4%BE%E5%8C%BA%E8%AE%A8%E8%AE%BA-Discussions-7c3aed?logo=github&logoColor=white" alt="GitHub Discussions 社区" /></a>
    <a href="https://github.com/hooosberg/SOP.md"><img src="https://img.shields.io/badge/底层协议-SOP.md%20v0.3-10b981" alt="底层协议 SOP.md" /></a>
    <a href="./paper/SOP_Tedcub_Technical_Report_CN.md"><img src="https://img.shields.io/badge/联合技术报告-v3.1%20(EN%20%7C%20%E4%B8%AD%E6%96%87)-0f766e" alt="联合技术报告 v3.1" /></a>
    <a href="https://doi.org/10.5281/zenodo.25184179"><img src="https://zenodo.org/badge/DOI/10.5281/zenodo.25184179.svg" alt="Zenodo 报告 DOI" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-555555" alt="MIT 开源协议" /></a>
    <img src="https://img.shields.io/badge/双语界面-EN%20%7C%20%E4%B8%AD%E6%96%87-6366f1" alt="中英双语" />
  </p>
  <p>
    <a href="./README.md">English</a> ·
    <strong>简体中文</strong> ·
    <a href="https://github.com/hooosberg/tedcub/discussions">社区讨论 (Discussions)</a> ·
    <a href="https://github.com/hooosberg/tedcub/releases/latest/download/Tedcub-macOS.dmg">下载 macOS (.dmg)</a> ·
    <a href="https://github.com/hooosberg/tedcub/releases/latest/download/Tedcub-Windows-x64.zip">下载 Windows (.zip)</a> ·
    <a href="./paper/SOP_Tedcub_Technical_Report_CN.md">联合技术报告 (v3.1)</a>（<a href="https://hooosberg.com/sop/report/?utm_source=tedcub&utm_medium=readme">网页学术版</a> · <a href="https://doi.org/10.5281/zenodo.25184179">Zenodo DOI</a> · <a href="./paper/SOP_Tedcub_Technical_Report_EN.md">English</a>） ·
    <a href="https://github.com/hooosberg/SOP.md">SOP.md 底层协议</a> ·
    <a href="https://github.com/hooosberg/tedcub-9b">Tedcub-9B</a> ·
    <a href="https://github.com/hooosberg/tedcub-robot">Tedcub Robot</a> ·
    <a href="./THIRD_PARTY_NOTICES.md">第三方鸣谢</a>
  </p>
</div>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/hero-squad-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/hero-squad-light.png" />
    <img src="./docs/assets/hero-squad-light.png" alt="Tedcub 多角色像素头像群聊与实时任务脑图" width="940" />
  </picture>
</p>

> **`SOP over model`（极简内核 × 开放外部生态）**
> 模型、订阅和命令行工具每年都在换代，但沉淀在你自己硬盘里的纯文本规则、工作流与避坑经验（[SOP.md](https://github.com/hooosberg/SOP.md) + 本地 SQLite）永远归你自己，可在 Claude Code、Codex、OpenCode、Antigravity、独立 API 与离线 Ollama 之间自由迁移。
>
> **为什么死守极简内核？** Tedcub 把复杂的终端、MCP、长期记忆与安全沙盒藏在熟悉的聊天壳层后面，**macOS 与 Windows 双端平权**，软件本体绝不硬塞垂直行业模板。各行各业的 SOP 配方、搭档班底与外部适配统一沉淀在 **[GitHub Discussions 社区](https://github.com/hooosberg/tedcub/discussions)**。
>
> **暂时没有付费 AI 订阅？** 内置仅供测试与试玩的免费模型网关（**ZenGate** / **9Router**），下载后 10 秒就能先跑起来体验，正式干活随时接回你自己的 CLI、API 或离线 Ollama。

---

## 核心功能模块

| 功能模块 | Tedcub 的核心能力与痛点解决 |
| :--- | :--- |
| **自带 AI 四象限按房独立路由** | 直接接管你已有的 AI：**本机外接 CLI**（`Claude Code` / `Codex` / `OpenCode` / `Antigravity agy`，支持 0 Token 动态拉取最新模型列表）、**独立模型 API**（OpenAI 兼容接口）与 **离线本地模型**（纯 CLI 懒启停 `Ollama`）。每个聊天窗独立切换「渠道 + 模型」，多房并发互不串流，故障直报零静默乱跳。 |
| **SOP 中枢神经系统（`SOP.md` 纯文本长期记忆）** | 左侧主导航轨直达独立全屏 **SOP 中枢神经系统**，原生内嵌 **[SOP.md](https://github.com/hooosberg/SOP.md)**（`sop-md`），提供 **「神经回路」** 实时互动视图（同屏展示 `hot-context` 工作记忆、`trails.log` 避坑痕量与 SOP `Field Notes` 沉淀）、**「记忆与规则」** 与容器自适应 **「SOP 图谱」**，并配 `<10ms` 零 Token 周期慢整理预检。 |
| **多角色像素群聊 + 任务脑图 + DAG 并发** | 直接说清目标，动态捏出像素头像 AI 搭档群聊分工（零内置垂直行业模板），右侧任务脑图实时呈现待命 / 运行 / 完成状态；无依赖步骤自动 **DAG 并发波次**推进，支持中途暂停、插话纠偏与断点续传。 |
| **88.4% KV 缓存与省流长记忆引擎（省 48%–57% Token）** | **60k/90k EOQ U 型切段** + 字节冻结 System 前缀（跨轮 KV 缓存命中 **87%–88.4%**、未缓存输入直降 **86%**）+ **`<5ms` 确定性交接棒**（中英硬锚点 20/20 留存）+ **三档工具按需加载**（聊天态 Schema **-83.5%**）。独立 **Token 优化** 与 **用量账单** 视图实时对比官方客户端省流，并折算官方 API 等价市值。 |
| **清晰三档安全模型 · 双端 232 项命令防火墙 · 定时与防休眠** | 首次安装默认安全**「只读观察」**，聊天框旁一键切换三档：**只读观察**（仅看禁写）、**审批执行**（非临时删文件/脚本清理/敏感凭据/提权与远程 SSH 强确认并配只读 AI 风险解读）、**全自动**（全程 0 弹窗无人值守，仅对物理删盘/裸块覆写与删系统/用户/工作区根执行 0ms 硬拦截；中途升档 0ms 秒解挂、降档即时收权撤卡），并向 `codex-cli` / `claude-cli` / `opencode-cli` 双透传权限，macOS 与 Windows 双端由 **232/232** 红队测试锁死。自带 SQLite 双模定时（0 Token 通知 vs 自动执行）与单房防休眠。 |
| **局域网手机端（PWA）与防休眠协同** | 默认关闭、按需一键开启的**手机端局域网访问**：支持同 Wi-Fi / Tailscale / 自定义远程地址下 **iPhone 扫码 + 6 位访问码** 全屏 PWA 运行，联动 DarkWake 免疫的 Mac 插电防休眠策略及跟随系统自适应中英双语。 |
| **10 秒一键引导与测试级免费试玩通道（可选）** | 欢迎页点击 **「一键自动配置并启动」** 即可自动扫描本机 CLI，或按需一键装通内置**仅供测试与调试**的免费网关（**ZenGate** / **9Router**），没有付费 Key 也能 10 秒跑通体验（日常主力干活推荐使用自己的 CLI、API 或离线 Ollama）。 |

<details>
<summary><strong>近期重要版本演进（v0.1.1 – v0.1.51）</strong></summary>

- **v0.1.51 — 内置 `AgentLimb v0.9.7` 与双端 `cua-driver v0.81.1` 对齐、跨平台 `exit 75` 安全会话自愈、零空载热插拔扩展槽与全模块版本号矩阵**：全面加固长驻会话自愈韧性、内置双核版本一致性与扩展物理隔离（`BUG-20261227-01`、`BUG-20261229-01`、`ARCH-20261229-02/03/04`）：① **内置双核升级与全界面模块版本号可视对齐**（`capabilities-manifest.json`、`core-capabilities.ts`、`capabilities.ts`、`PluginsDialog.tsx`、`SystemDashboardPanel.tsx`、`AboutSettingsPanel.tsx`）：内置浏览器操控升级至 **`AgentLimb v0.9.7 (l30)`**（长链条批处理提速 86.5%、闭影 Shadow DOM 穿透、富文本编辑器直写与 `read_page(mode:"diff")`），macOS Universal **`cua-driver`** 升级至 **`v0.81.1`** 与 Windows x64 同版对齐，并在「能力与扩展」「系统仪表盘」「关于」三处面板完整展示内核、内置能力与外置扩展精确版本号；② **安全会话/鉴权失联自愈 × 温池污染淘汰 × 双端壳层 `exit 75` 监督对齐**（`runtime-health.ts`、`agy-acp-client.ts`、`channel-health.ts`、`CoreHealthAlertBanner.tsx`、`shells/macos/Sources/main.swift`、`shells/windows/Program.cs`）：自动识别 macOS 钥匙串/安全会话切换（`OSStatus -26276` / `Authentication required`）与全渠道永久认证失效，即时淘汰受污染 ACP 温池进程杜绝 3×30s 盲目重试，收敛 `provider-plugins` 默认模型单一真源，放行已鉴权手机远程端一键优雅恢复，并将 Windows C# 桌面壳对齐 `TEDCUB_SHELL_SUPERVISED=1` 与 `exit 75` 自动重拉监督（`npm run test:runtime-health` 10/10 全绿）；③ **零空载热插拔扩展槽与五重隔离门禁**（`platform/capabilities-adapter-*.ts`、`mcp-bridge.ts`、`tools.ts`、`verify-core-capabilities.ts` C11–C12）：新增可选外部本地扩展槽（`~/.appdom-driver`，`bundled: false`），未安装时 0 工具 Token、0 进程开销，就绪后自动激活外接 CLI（单宿主防双起）与直连模型 API 双通道；④ **Windows YAML 反斜杠反转义与显式挂载豁免**（`sop-kernel/src/{hub,kernel}.ts`）：修复 `sop-workspace.yaml` 双引号 Windows 路径反转义并豁免显式 `@mounts` 根目录受系统 `Temp` 过滤影响。

- **v0.1.50 — 远程与大房间首屏直降 99%（动态 API 压缩 × 列表/详情分层投影 × SQLite 历史快照自动瘦身）与反迎合批判性协作骨架**：彻底根治手机 5G/VPN/局域网远程访问及百房级长期工作区的首屏慢加载，并同步升级批判性协作底线（`PERF-20261227-01`、`FEAT-20261226-02`）：① **流式安全动态 API 压缩中间件**（`packages/server/src/http-compression.ts`、`index.ts`）：对 `>= 1 KB` 的 `/api/*` JSON/文本响应按客户端协商自动启用 Brotli（`br` quality 4）或 Gzip（level 6），严格绕过 SSE（`text/event-stream`）、二进制流与 `no-transform` 响应，完整保留 `Vary: Origin` 与多条 `Set-Cookie`；② **房间列表/详情分层瘦身投影**（`packages/server/src/room-projection.ts`）：`/api/rooms`、变更快照、回收站列表与 SSE `room_updated` 剥离已封存历史段及后端专用提示词缓存块（`hotContextSnapshot` / `hotContextDigest` / `carryoverBaton` / `cliSession*`），仅保留活跃段轻量指标与最新 12 条 `assets`（单房详情 `GET /api/rooms/:id` 仍保留全量 `assets` 与分段元数据），实测 155 房真库首屏从 **12.51 MB 直降至 128 KB Gzip / 102 KB Brotli（体积直降 99.0%–99.2%，提速近百倍）**；③ **SQLite 封存段快照自动清理**（`packages/sop-kernel/src/storage.ts`、`kernel.ts`）：切段/清房即刻销毁失效 `hotContextSnapshot`/`hotContextDigest` 并于启动时幂等压缩 `rooms.room_json`，从磁盘源头止住膨胀（新增永久门禁 `npm run test:remote-transport`）；④ **KV 缓存安全的反迎合批判性协作骨架**（`packages/sop-kernel/src/rollover.ts`）：零每轮启发式开销，在字节冻结跨段前缀与 `fastPath` 内置直谏反迎合与实测验收底线并完成 OSS 无悬空引用解耦（`test:resilience` 全绿）。

- **v0.1.49 — 清晰三档权限边界（全自动真 0 弹窗）、升降档双向收敛状态机与主管派单持久化 FIFO 队列**：彻底消除无人值守长跑中的误弹窗中断，并补齐多房并行派单的可靠排队（`SEC-20261226-01`、`FEAT-20261226-01`）：① **清晰三档分工 × 232/232 双端红队门禁**（`harness-auth/src/policy.ts`、`manager.ts`、`room-auth.ts`、`server/src/index.ts`、`PermissionsSettingsPanel.tsx`）：**全自动（Full-Auto）** 真正做到全程 0 弹窗无人值守，同时仍对物理删盘/裸块覆写（`mkfs` / `diskutil erase*` / `dd of=/dev/*` / Windows `format` / `diskpart` / `Clear-Disk` / `Format-Volume`）与系统/用户/工作区根目录毁灭执行 0ms 无条件硬拦截；普通非临时删文件、脚本动态删除、凭据读取、提权强推与远程高危运维统一收口至 **审批执行（Ask）**，且确认卡新增一键「切换为全自动」入口；② **升降档双向实时收敛状态机**：运行中由「审批执行」升档至「全自动」时，在途挂起的合法审批卡 0ms 自动放行续跑（毁灭性硬拒仍锁死）；降档时即时清空非 `room_read:` 会话授权并中止在途挂起卡，彻底堵死 TOCTOU 竞态（双端 **232/232** 红队全绿）；③ **主管派单持久化 FIFO 接续队列**（`sop-kernel/src/storage.ts`、`server/src/workspace-host.ts`、`index.ts`）：向忙碌中的下属搭档房间派单时不再直接报 `ROOM_BUSY` 失败，而是落盘 SQLite（`workspace_dispatch_queue`）按先来后到顺序自动排队并在当前轮结束或重启后自动接续执行（`test:orchestrate` **40/40** 全绿）。

- **v0.1.48 — 全站渐进式渲染与原生视口跳过、SOP 图谱视觉修复、仪表盘轨迹惰性拉取与软件内轻引导**：面向长期大体积记忆与高频长任务的 UI 性能与体验收口（`PERF-20261225-01`、`UX-20261225-01`）：① **零重依赖统一渐进加载 × `content-visibility: auto`**（`utils/progressive-list.ts`、`ProgressiveListFooter.tsx`、`styles.css`）：抽离支持 `head`（向下加载更多）与 `tail`（向上加载更早）的通用渐进窗口，全量覆盖记忆与规则（含 `useDeferredValue` 防敲字掉帧）、SOP 图谱（新增节点筛选与 Shared 渐进展开，点选任意 Master 自动带出全部关联节点）、系统仪表盘（轨迹 / 异常 / Skills）、长任务执行时间轴（默认直展最近 20 步）、历史搜索与书签（`Map` `O(1)` 索引）、按模型账单（默认 Top 8）、定时任务（取消 50 条硬截断改为待办 20 / 已完成 10 分批）、归档预览与群成员候选，并对聊天主窗已落定历史消息与长列表卡片启用浏览器原生 `content-visibility: auto` 跳过视口外排版重绘；② **SOP 图谱视觉与后台刷新收口**（`SopTopologyTab.tsx`、`App.tsx`）：修复 Master 垂直居中导致的左侧大片空白并移除重复「全屏查看」按钮；`refreshAll()` 不再无条件拉取 `listTraces()` 改为打开仪表盘时按需拉取；清理 1,007 行零引用旧组件 `SopInspectorDrawer.tsx`；③ **软件内生态轻引导与双端文案对齐**（`DraftStage.tsx`、`AboutSettingsPanel.tsx`、`i18n.ts`）：打磨空态中英一句话引导（兼顾 macOS / Windows 措辞并挂接 Workflow Discussions 入口），将「关于 → 链接与许可」收口为 2×3 网格直达独立官网、GitHub Discussions、`SOP.md` 与 GitHub 仓库。

- **v0.1.47 — 外接 CLI 权限双透传、纯净三档安全模型收敛、Windows/macOS 纵深命令防火墙、降档防 TOCTOU 收权与极简贡献者墙**：闭环 GitHub Issue #5（感谢 **@Beton99** 详细复现与排查）并完成 macOS / Windows 双端独立沙盒全量安全红队加固（`SEC-20261225-01/02/03`）：① **三家外接 CLI 权限新/旧会话双透传**（`packages/harness-pi/src/external-cli.ts`、`gemini-cli.ts`、`engine.ts`）：将房间有效权限（`readonly` / `workspace` / `full-auto`）透传至 `codex-cli`（新会话与 `exec resume` 均传顶层 `-a never -s <read-only|workspace-write|danger-full-access>`、补齐 `resume` 缺失的 `--skip-git-repo-check` 与 `--add-dir`，并结构化提取 `turn.failed` / `approval request failed` 报错）、`claude-cli`（`--permission-mode` + `--disallowedTools` + `--add-dir`）与 `opencode-cli`（`--auto`）；② **架构减法回归纯净三档**（`harness-auth`、`room-auth.ts`、`web-chat`）：全栈移除与「全自动」语义重叠的「临时通行（`taskLease`）」（服务端拒收旧 `allow_task` 返回 400），回归清晰三档（只读观察 / 审批执行 / 全自动），且四道核心安全红线与毁灭性硬拒在「全自动」下永久生效；③ **降档强收敛与跨平台纵深防火墙**（`room-auth.ts`、`harness-auth/src/policy.ts`）：降档时立即清空非 `room_read:` 会话放行（保留 `@` 跨房读授权）并中止在途审批卡杜绝 TOCTOU 竞态；新增 **Windows 原生破坏性命令防火墙**（保留 Windows 反斜杠路径、硬拦截 `rmdir /s`/`rd /s`/`del /s`/`Remove-Item -Recurse` 删系统/用户/工作区根、强确认 `format`/`diskpart`/`Clear-Disk`/`reg delete`/`powershell -EncodedCommand`）与 **macOS / POSIX 混淆绕过加固**（递归解包 `osascript -e 'do shell script'` 与 `base64 -d | sh`、拦截 Finder/Notes 破坏性 AppleScript、`security` 钥匙串读取与扩展凭据目录、`curl | bash`、`xargs rm`、`chmod -R 000 ~`、`perl/php unlink`、`crontab -r` 与空重定向清空，且 10/10 常见良性命令 0 误报），`npm run test:security-redteam` 扩容至 **215/215** 并在真实 macOS 与 Win10 双端验真全绿；④ **「关于」页极简贡献者墙与模型清理**（`AboutSettingsPanel.tsx`、`registry.ts`）：将「关于 → 贡献者」重构为极简无外链紧凑名牌流（`xin`、`Mason`、`Beton`），同步移除已下线的 `gemini-pro-orchestrator-argon`。

- **v0.1.46 — ACP 推理挡位动态 `configId` 解析、回读告警、Orchestrator 快档映射与社区贡献者致谢**：闭环 GitHub Issue #4（感谢 **@korrachung** 排查审计）：① **动态 `configOptions` 解析与非静默诊断**（`packages/harness-pi/src/agy-acp-client.ts`、`gemini-cli.ts`）：在 `session/new` 与 `session/resume` 中提取 `configOptions` 并优先按 `category === "thought_level"` 解析真实 `id`（未声明时回退 `"thought_level"`，兼容 `id: "effort"` 等其他 ACP 实现）；兼容 `session/set_model` 返回 `{}` 不回吐新选项的实盘行为，仅在确认选项对应当前活跃模型时前置拦截越界档位；移除空 `catch {}`，将前置跳过、RPC 拒绝与 `currentValue` 回读不一致统一输出 `console.warn` 与可选 `result.configWarnings`（新增 `npm run test:acp-effort`，7/7 全绿）；② **统一快档模型映射并补齐 Orchestrator**（`gemini-cli.ts`、`summary.ts`、`security-reviewer.ts`）：抽离共享 `resolveFastAgyModel()` 并补充 `gemini-pro-orchestrator-neon → gemini-4-neon-low`、`gemini-pro-orchestrator → gemini-4-carbon-low`，修复摘要与安全审查因 `agy acp` 拒收 `low` 而静默退回默认高推理档慢跑的问题；③ **「关于」页新增 GitHub 贡献者**（`AboutSettingsPanel.tsx`）：追加 Mason（`@korrachung`），致谢 Issue #2 与 Issue #4 贡献。

- **v0.1.45 — 左侧独立「SOP 中枢神经系统」工作区、「神经回路」实时互动科普、容器自适应 SOP 图谱与零 Token 周期慢整理闭环**：将「快蚂蚁 × 慢黏菌（一快一慢）」双速演进模型产品化落地为日常零开销的内置插件（`sop-consolidation`）：① **零 Token 拓扑体检内核与周期自整理引擎**（`sop-kernel/src/topology-audit.ts` / `server/src/sop-maintenance.ts` / `/api/sop/topology` / `/api/sop/maintenance-*`）：纯本地 `<10ms` 只读解析 Master→Shared 可达率（`aiReachabilityRate`）、`@mounts` 有效率、0 入度孤岛、断链、同物理文件别名去重、超 12 条 `Field Notes` 膨胀与 `trails.log` 过期冷却（精准保留带 `req:` 前置门控条目不误报）；按周/双周/月像自动保存一样静默预检，结构全绿 0 Token 跳过，仅检出问题时生成确定性体检单提醒或空闲派给绑定 AI 搭档（固化门禁 `npm run test:sop-consolidation`）；② **左侧一级全屏工作区「SOP 中枢神经系统」与容器自适应图谱**（`SopMemoryStage.tsx` / `MemoryRulesView.tsx` / `SopTopologyTab.tsx` / `ActivityRail.tsx` / `MobileNavDrawer.tsx`）：紧挨「Token 优化」正下方新增独立全屏入口（同时在「设置 → 系统仪表盘」完整保留自适应视图与一键全屏跳转），拓扑图升级为 `ResizeObserver` 容器自适应布局、CJK 感知截断、「一屏全览 / 恢复标准展开」切换与全屏右侧 sticky 详情卡；③ **「神经回路」实时互动科普 × 跨层实况同屏融合**（`SopNeuralLoopView.tsx` / `GET /api/hot-context`）：首屏以亮/暗自适应四环交互式 SVG 回路图（**① 开工合体 → ② 干活兜底 → ③ 干完反哺 → ④ 睡眠修剪**）结合人脑类比与此刻真实系统读数直观呈现快慢双层协同，下半区并排融合展示本机 `hot-context` 高频活跃项目/跨房拍板决策与 SOP `Field Notes` 反哺进度条（动效遵守 `prefers-reduced-motion` 与遮挡停帧，空转 0% GPU）。

- **v0.1.44 — 插件化 `/goal` 长任务闭环、抗休眠自愈、动态 `+` 插件菜单与零偏移胶囊高亮、目标栏精修及 macOS 多账号配额切换**：聚焦无人值守长任务稳定性与输入框/账号体验升级：① **`/goal` 七态有限状态机与五大中断根因修复**（`sop-kernel/src/goal.ts` / `harness-pi/src/goal-plugin.ts` / `context-plugins/goal-contract-context-plugin.ts` / `turn-recovery.ts` / `inflight-recovery.ts` / `agy-acp-client.ts` / `gemini-cli.ts`）：新增 SQLite `room_goals` 与只读 `goal_events` 审计流水、`tedcub_goal` 工具与 Stop Hook 门禁（防早退 / 可选 `--verify` 验收 / 预算上限 / loop 熔断）；`SleepGuard` 接管活跃后台任务与未完结目标，引入 `didHostSleepDuringDelay` 休眠跳变宽限重置；拆分 `deny_timeout`（`paused_approval` 恢复卡）与用户拒绝；重启自动续跑；新增 `stripGoalSlashTokenForModel()` 剥离转发给下游 CLI 的 `/goal` 前缀杜绝双重钩子打架；补齐 `tedcub_append_trail` / `tedcub_register_asset` 参数别名容错（固化门禁 `npm run test:goal` 10/10）；② **插件化 `+` 菜单、零偏移灰底胶囊高亮与目标栏瘦身**（`composer/{types,registry}.ts` / `persona-mention-plugin.ts` / `goal-command-plugin.ts` / `ChatComposer.tsx` / `TaskPlanTray.tsx` / `plugins/index.ts` / `styles.css`）：`+` 升级为动态弹出菜单（添加文件 + `@` + `/goal`），统一前导空格插入并支持句中 `/goal <目标>` 解析；保留原生 `<textarea>` 新增像素对齐零宽度偏移镜像胶囊层高亮已命中 `@`/`/goal`（邮箱/陌生名/路径/URL/代码保持纯文本）；「设置 → 插件」联动后端 `disabledContextPlugins`；`TaskPlanTray` 收起态移除右侧跳数只留状态徽章与摘要，展开区补齐「自动续跑额度」独立说明卡；③ **Antigravity（`agy`）多账号隔离与实时配额监控（macOS）**（`agy-accounts.ts` / `AgyAccountsSection.tsx` / `agy-quota.ts` / `/api/agy-accounts/*`）：基于独立 macOS Keychain 槽位支持 `--no-browser` 登录、多账号一键热切与 5h/周配额实时展示，Windows/Linux 优雅返回 `supported: false`。

- **v0.1.43 — 全渠道上下文窗口自适应探测、跨通道思考流统一、「停止」防卡死加固、舒缓瀑布流与隧道离线防死循环**：完成五项横跨直连 API、本地模型、外接 CLI 与前端渲染的体验和稳定性升级：① **全渠道窗口探测与 400 超限自愈**（`context-window.ts` / `rollover.ts` / `turn-watermark.ts` / `sensory-membrane.ts` / `ollama.ts` / `engine.ts`）：自动探测自托管/本地后端真实 `n_ctx` / `max_model_len`（兼容 llama.cpp / Ollama / vLLM），把系统提示词与工具 Schema 开销纳入预算，补齐浏览器/桌面封装工具观察脱水，支持大窗切小窗的工具配对安全无损裁剪，并在 400 超限时学习真实上限单次自动续跑（`test:watermark` W1–W10）；② **全通道思考流统一与「停止」防卡死全链路加固**（`reasoning-stream-filter.ts` / `ExecutionTimeline.tsx` / `api.ts` / `App.tsx` / `agy-acp-client.ts` / `external-cli.ts` / `tools.ts`）：新增跨分片内联 `<think>`/`<thought>`/`<reasoning>` 标签剥离，统一三家外接 CLI 推理事件进 `thinking` 时间线，工具前过渡旁白经 `delta_reset` 上移收敛且只要仍有活跃步骤即统一保持顶部思考流缩略窗；前后端全链路打通 `reader.cancel()` 中止竞速、`1.8s` 自动强停升级、`3.5s` 硬解锁兜底与 ACP / CLI / `pi` 工具中止逃生定时器，彻底告别点击「停止」后长期卡死；③ **多房并发模型归属修正与顶层 stale `baseUrl` 收口**（`App.tsx` / `engine.ts` / `server/src/*`）：乐观气泡与 `activeTurnHub` 快照统一按目标房间解析 `getRoomActiveModelInfo(roomId)`，切回 CLI 模式时清空顶层残留 `baseUrl`；④ **执行过程默认定位最新步骤与舒缓流式渲染**（`scroll-anchor.ts` / `ChatStage.tsx` / `MarkdownRenderer.tsx` / `styles.css`）：点开工具/思考时间线直达最新步骤并粘性跟随，引入临界阻尼弹簧滚动 `stepCriticallyDampedChase` 与收窄淡入尾窗，消除高速吐字时的跳弹与白闪；⑤ **HTML 错误页剥离与 HTTP 530 / Error 1033 隧道离线防死循环重试**（`channel-health.ts` / `turn-recovery.ts`）：将数 KB 原始 HTML 错误页剥离为清晰单行摘要，识别 `530` / Cloudflare `Error 1033` / `1016` 为 `SERVICE_NOT_RUNNING` 避免对已下线隧道盲目重连续跑（同步补齐 `readAppVersionMeta()` UTF-8 BOM 兼容与 `build-zip.ps1` 无 BOM 写入）。

- **v0.1.42 — Claude / Codex / OpenCode 外接 CLI 动态模型发现、OpenCode v2 零常驻防偷启、自定义模型 ID 输入与输入框模型名自适应宽度**：彻底告别外接 CLI 静态过期模型列表，全部采用 **0 Token、零后台常驻进程、15 分钟缓存 + 非阻塞刷新**（闭环 GitHub Issue #3）：① **统一动态发现模块**（`packages/harness-pi/src/external-cli-models.ts`）：**Claude Code CLI** 走 `stream-json` `control_request: initialize` 实时拉取账号可用模型（实测 ~300 ms，离线兜底 `~/.claude/cache/model-catalog/published-*.json`）；**OpenAI Codex CLI** 短生命周期拉起 `codex app-server`（JSON-RPC 2.0 `initialize` → `initialized` → `model/list`，拿完即退零常驻，兜底 `$CODEX_HOME/models_cache.json` 并按 `visibility` + `priority` 升序排序）；**OpenCode CLI** 优先传 `--standalone`（兼容旧版 v1 自动回退），根治 OpenCode v2 默认偷启 ~400–576 MB 常驻服务 `opencode serve --service`；② **GPT-6 档位匹配与预设刷新**：将 `isCodex` 与 `model-token-profile.ts` 正则放宽至 `gpt-[456]` 确保 GPT-6 系列精准命中 60K/90K 切段甜点档，刷新 Claude / Codex 兜底预设并新增 `POST /api/config/llm/modules/:id/refresh-models`；③ **交互与显示升级**：设置页（`LlmSettingsDialog.tsx`）与聊天框切换器（`ChatComposer.tsx`）为全部外接 CLI 补齐「刷新模型」与「自定义模型 ID」输入；移除输入框模型胶囊固定 `max-w-[230px]` 改为 `max-w-full` + `min-w-0 truncate`，宽度够时自动显示完整模型全称，窄屏才平滑省略；已通过本机真机 `claude`、`codex 0.179.0` 与 `opencode v2.5.1` 实盘验证（新增 `npm run test:cli-models`）。

- **v0.1.41 — 内置双插件平台适配隔离层、Windows 封装装配硬门禁与终端 UTF-8 修复**：彻底打通 Windows 便携包对两大内置 MCP 插件（**AgentLimb** 浏览器控制 + **cua-driver** 桌面控制）的开箱即用体验，同时保持核心业务逻辑与苹果主线零改动（`ARCH-20261221-02`）：① **单一资产清单 × 三平台能力适配器**：新增 `packages/harness-pi/src/platform/capabilities-manifest.json`（锁死 `AgentLimb v0.9.6` 与 `cua-driver v0.81.1` 双端 64 位 SHA-256 及 Windows 伴随文件清单）与 `capabilities-adapter-{darwin,win32,linux}.ts`，`core-capabilities.ts` 彻底清零 `process.platform` 分支；Windows 侧补齐 `~/.agentlimb/host/mcp-server.mjs` 与 `%LOCALAPPDATA%\cua-driver`/`%PATH%` 兜底探测、Windows 伴随件完整性校验、内置 MCP 子进程 `windowsHide: true` 防闪黑窗，并对齐 `cua-driver v0.81+` 新工具面动态探测引导；② **Windows 双插件自动装配与压包硬门禁**：新增 `shells/windows/stage-vendor-capabilities.ps1`（`npm run stage:windows:vendor`）按清单自动拉取并 64 位 SHA-256 校验装配 `vendor/agentlimb`（`host/`+`kernel/`+`extension/`）与 `vendor/cua-driver`（含 `cua-driver-uia.exe`/`cua-cursor-theme.exe`/`cua_driver_sdk.dll` 等完整 8 文件全家桶），将 `build-zip.ps1` 与 `release-windows.yml` 由缺失静默跳过升级为压包前后双硬验尸门禁，并修复 `sync-core-capabilities.mjs` Windows 伴随目录整拷；③ **双端插件引导分流与 Windows 终端 UTF-8 修复**：设置弹窗按系统分流引导（Windows 浏览器优先适配 **Edge** `edge://extensions` 与 Chrome、桌面驱动走 Windows UIA 校验），`run_command` 在 Windows 自动注入 `chcp 65001>nul` 与 `PYTHONUTF8=1` 根治中文路径 GBK 乱码，全部行为由 `npm run test:core-capabilities`（C1–C10）永久守门。

- **v0.1.40 — 原生一键免费网关安装引擎、双端平台封装适配层解耦与「仅供测试与调试」免责警示**：打通零配置国内直连双端开箱体验，并将 macOS / Windows 平台差异彻底隔离至独立封装适配模块（`FEAT-20261221-01`、`ARCH-20261221-01`）：① **原生一键脚本安装内核**：新增 `gateway-installer.ts` 与流式安装接口 `POST /api/config/llm/modules/:id/install`，首次引导优先一键装通零依赖单文件 **ZenGate**（国内镜像优先 + GitHub 回退 + SHA-256 原子校验，失败自动回退 **9Router**），设置页两路免费网关均补齐「一键自动安装并启动 / 修复」按钮与实时进度日志；**9Router** 自动测速选最快 npm 源、预装 `wreq-js` 并将默认首位升级为 `oc/deepseek-v4.1-flash-free`；② **核心一套代码 × 独立平台封装适配层**：将 macOS（Universal 签名二进制镜像、`~/Library/Application Support/zen-gate`、30s 9Router 首次冷启宽限兼容 sqlite/systray 自愈、Go 源码编译兜底）与 Windows（x64 镜像+GitHub 回退、`%APPDATA%`、`npm.cmd`、unlink-before-rename、自动检测并静默补装微软 `vc_redist.x64.exe` 解决 `vcruntime140.dll` 缺失）全部隔离至 `packages/harness-pi/src/platform/gateway-adapter-{darwin,win32,linux}.ts`，核心业务文件零 `process.platform` 分支（`test:gateway-linkage` 13/13 永久锁死）；③ **模型设置明确测试警示**：在设置页与引导页为 ZenGate / 9Router 补齐「仅供测试」徽章与分组下方双语警示条，明确第三方开源免费聚合器不保证长期稳定可用，正式使用推荐本机 CLI、独立 API 或本地离线模型。
- **v0.1.39 — 独立渠道架构简化、三大网关开关联动防崩、macOS 会话生命周期加固与三层防线「本段任务临时通行证」**：完成模型渠道与启动生命周期全链路排雷，并落地多步长任务安全门无疲劳授权体系（`BUG-20261221-01/02/03`、`SEC-20261221-01`）：① **零静默跳转与零主动探测**：移除跨渠道自动保底跳转与启动/健康检查远程探测，全部 8 大渠道（CLI、网关、独立 API、Ollama）显式开关独立运行、故障直报结构化 `[CHANNEL_ERROR · <provider>/<model> · <code>]` 错误码；`ZenGate` `unknown` 状态诚实保留不再伪标 `ready`；显式关闭开关的渠道零 HTTP 请求、零子进程拉起；② **恢复判定与 TLS 边界修复**：修复 `turn-recovery.ts` 误杀包装后 `[CHANNEL_ERROR]` 导致 3× 自动复查失效的回归，收紧 TLS 豁免至证书校验失败（瞬时握手超时仍可恢复），同步修复 `gemini-cli.ts` 半截输出后吞掉报错误标 `ok`；③ **三大网关防崩溃与全模块联动**：为 `ninerouter.ts` / `zengate.ts` / `ollama.ts` 补挂 `child.on("error")` 与可执行性校验（根治 `ENOENT/EACCES` 炸穿 Core），关闭默认渠道时仅晋升 `enabled && running` 运行态渠道，编辑暂停网关的 `defaultModel` 不误关开关，Ollama `410` 退役模型同步自愈 `llmConfig.model`，新增永久交叉门禁 `npm run test:gateway-linkage`（11/11）；④ **macOS 会话绑定核心与更新器加固**：通过 `getaudit_addr` 将核心进程绑定至当前 Aqua 登录会话、拒绝 `parentPid == 1` 孤儿与跨会话旧核心，核心补 `SIGHUP` 与空闲态宿主存活自回收，`TedcubUpdater.swift` 超时先清子进程并强制校验签名 `Team ID` 一致性；⑤ **单命令 `mktemp` 防误伤与三层防线「本段任务临时通行证（Task Lease）」**：`policy.ts` 新增保守单命令 `/tmp` `mktemp` 临时变量追踪（消除 `ASKPASS=$(mktemp /tmp/...) && rm -f "$ASKPASS"` 误触本地删除门截胡远程租约，同时严格拦截重赋值与走私攻击）；新增纯内存单房「本段任务临时通行证」（L0 毁灭性删盘永硬拦、L1 磁盘格式化与 `.env`/`id_rsa`/`*.pem` 凭据永逐次确认且防伪造、L2 常规安全门在任务活跃期内一次性免打扰通行、空闲 15 分钟自动收回/硬上限 2 小时、聊天顶部悬浮毛玻璃可展开胶囊可随时查看说明并一键收回，同时照常记审计日志），全量安全红队门禁扩容至 **210/210**（`npm run test:security-redteam`）。
- **v0.1.38 — 纵深安全门禁完整闭环：单房单机远程运维临时租约、隔离态 AI 安全二次审查官、脚本正文解包审查与 189 项红队门禁**：完成 Tedcub 三道防线安全门禁架构全量落地与攻防补洞（`SEC-20261219-02` / `03` / `04`）：① **单房单机远程运维专道**（`policy.ts` / `room-auth.ts` / `PermissionPromptCard.tsx` / `RoomAuthModal.tsx`）：对 `ssh`/`expect`/`sshpass` 精准拆分本机侧与单台远端归属，确认本机 100% 干净后走靛蓝远程授权卡，支持仅限当前房间内存态 `remote_host:<主机>` 临时租约（不落盘 SQLite、重启/清房自动失效、房间权限页一键撤销）；② **隔离态只读 AI 安全二次审查官**（`security-reviewer.ts`）：仅在规则引擎判 `ask` 弹窗时按需触发（日常放行 0 延迟 0 Token），以独立无工具快模型在 5.6 秒超时兜底内输出 1–10 危险系数、人话解读、影响范围与用户意图核验，代码写死仅有参谋权绝不代客放行；③ **封堵两步脚本穿透 + 目录边界前置 + 凭据强单次**：对 `bash`/`sh`/`python3`/`node`/`expect -f`/`./foo.sh` 等本地脚本执行自动读取脚本正文（去注释 + 静态变量解析）回送 L1/L2 与敏感路径检查并联动 AI 审查官解读；将 `external_directory` 工作区边界检查前置到普通 `sessionGrants` 之前并按目录隔离签发 `external_dir:<目录>` 可撤销徽章；对 `**/.env*`/`**/*.pem`/`**/*id_rsa*`/`**/*id_ed25519*`/`**/*.key` 硬锁强制逐次确认；全量安全红队门禁扩容至 **189/189**（`npm run test:security-redteam`）。
- **v0.1.37 — 四级删除安全门、引号/Heredoc 状态机防注入、ACP 零穿透加固与默认接入 Gemini Helium**：面向真实误删风险完成全栈安全架构升级（`SEC-20261219-01`），并同步接入 Google Antigravity 新一代高速模型 **Gemini Helium**：在 `harness-auth/src/policy.ts` 重写引号/转义/Heredoc 感知的子 Shell 扫描状态机，精准拦截双引号内裸反引号与 `$(...)` 命令替换且对单引号/转义反引号/`<<'EOF'` 零误报；将 L1 绝对硬拦截扩展至核心用户资产根（`~/Desktop`/`Documents`/`Downloads`/`Library`/`.tedcub`）与已授权工作区根目录本身；新增 **L2 普通删除安全门**（即使处于「全自动」或 `allow_session` 也不可绕过：除 L3 `dist`/`build`/`node_modules` 等构建缓存与 `/tmp` 子项外，任何 `rm`/`unlink`/`find -delete`/`rsync --delete`/`git clean -f`/`git reset --hard`/`git checkout .`/脚本删除与 `delete_file` 一律弹单次不可记住红框并列出具体路径）；锁定 `agy-acp-client.ts` 永久向底层回传 `allow_once` 并在 `engine.ts` `onRawToolCall` 加装观测层安全熔断器，同步扩容红队测试至 **150/150**（`npm run test:security-redteam`）；在 `AGY_PLUGIN_PRESET_MODELS` 头部加入 `gemini-helium-{xhigh,high,medium,low}`，并将 Antigravity CLI 默认模型升级为 `gemini-helium-high`（快速摘要自动降档 `gemini-helium-low`）。
- **v0.1.36 — 对齐 `SOP.md v0.3.14` 与 `AgentLimb v0.9.6`、6 层抗记忆投毒写回门禁、视觉与感官膜双维脱水及 4 层安灯熔断**：将具身机器人项目（`hooosberg/tedcub-robot`）实盘验证的四大可靠性支柱系统化反哺至 Tedcub 生态（`FEAT-20261218-01`）：同步内嵌 `SOP.md v0.3.14`（`81b76e9`）并在 `SopHub.appendTrail` / `backpropFieldNote`（`hub.ts`）落地 6 层抗记忆投毒门禁（拦截空值、瞬态网络/限流误写永久 `[x]`、无证据来源、越界目标、同日重复与超长注入）；新增视觉与工具感官膜（`sensory-membrane.ts` + `pi-runtime.ts`），历史截图只保留最新 2 帧（图像载荷直降 -82%）、超长网页/无障碍树/桌面 JSON 脱水摘要（文本体积直降 -89%）；升级 `TurnProgressMonitor`（`turn-progress-monitor.ts`）支持 4 层结构化错因直认（无缝对接 `AgentLimb v0.9.6` 的 `[agent_protocol]` / `[browser_permission]` / `[bridge_runtime]` / `[target_page]` 标签与 `UNCHANGED_STATE` 防无效点击增量告警）及同错因连续 5 次自动安灯拉闸；固化永久回归门禁 `npm run test:embodied-backport` 并补齐四开源仓（`SOP.md` / `tedcub` / `AgentLimb` / `tedcub-robot`）互链索引。
- **v0.1.35 — 三层结构化回合自愈、半截播报断尾盲区封堵、同房重编译串行宽限与有上限 3 次定时复查兜底**：在 `agy-acp-client.ts` / `gemini-cli.ts` / `harness-auth/types.ts` 新增 `textCharsSinceLastDenial`、`textCharsSinceLastToolError` 与一等 `resourceDeferred` 信号，彻底根治前半轮进度播报掩盖尾部算力/权限拦截或工具报错导致任务被误判 `ok: true` 原地烂尾的问题；在 `resource-gate.ts` 新增同房串行等待宽限 `sameRoomWaitTimeoutMs`（默认 `90s`），避免同一房间并行重编译在 `20s` 处自相拦截，并将算力让路从 SOP `[x]` 永久禁令中拆出优先回合内即时续接；新增服务端独立自愈模块 `turn-recovery.ts`（联动 `sop-kernel` 与 `scheduler-runner.ts`），任意可恢复异常即时续接仍未收口时跳过误切段并自动挂起最多 **3** 次递增退避 `self_check` 接力（算力延后槽空秒级提前唤醒；手动停止/交互选择/永久鉴权错误/死循环熔断/已自设复查严格豁免；用户插话接管自动撤销过期兜底；第 `3/3` 次强制产出确定性进度与卡点收尾单），同步固化永久回归门禁 `npm run test:recovery`（`BUG-20261217-02`）。
- **v0.1.34 — Windows/macOS 原生桥注入竞态修复、设置表单重聚焦防覆写与长任务超时自动进度收尾**：彻底修复 GitHub Issue #2 并同步加固双端壳层：`shells/windows/Program.cs` 将 `ConfigureWebView2` 改为 `async Task` 并在首次导航前 `await` 预注脚本，补齐 `NavigationCompleted` 缺失补注与 `shell.log` 报错上报；Windows 与 macOS 注入脚本均优先挂载 `window.TedcubNativeShell` 并对 `document.documentElement` 做空值与 `DOMContentLoaded` 兜底；前端 `LlmSettingsDialog.tsx` 抽离 `shouldSeedLlmSettingsForm` 守卫，弹窗编辑期间不再被 `tedcub:window-focus` 触发的 `/api/health` 刷新覆写路径/API Key；内核层新增 0-tool `terminal_failure_wrapup` 与确定性进度兜底报告并修正跨子回合累计工具步数（`BUG-20261216-02`、`BUG-20261217-01`）。
- **v0.1.33 — 对齐 `SOP.md v0.3.13`、记忆与路径双层净化、联邦 `extra_runs_dirs` 活跃工单扫描与诊断口径拆分**：同步内嵌上游 `SOP.md v0.3.13`（`89965a9`），过期 `[~]` 冷却轨迹在运行态自然淡出不再污染活跃提示；加固 `hot-context.ts` 与 `agy-acp-client.ts` 路径/资产源头提取与加载自愈（反斜杠规范化前拦截残片、屏蔽 `/dev/*`/`/api/*`/裸用户目录与多项目容器目录、保护带 `.gitignore` 真实项目）；`SopHub.listActiveRuns()`（`hub.ts`）支持解析声明式 `extra_runs_dirs` 并自动过滤 `completed/done/abandoned/cancelled` 工单；`diagnostics.ts` 拆分正常长耗时工具回合（>30s 构建/渲染标为 `ok · 含长耗时工具`）与真实模型/内核卡顿，并固化回归门禁 `npm run test:memory-hygiene`（`BUG-20261216-01`）。
- **v0.1.32 — 按模型绑定最优切段覆盖、广义 EOQ 预测对齐、跨段静态前缀置顶与底部极简「一键复测优化」**：在 `sop-kernel` 新增 `modelTokenOverrides`（按 `provider::model` 绑定各模型最新复测/手动档位，切模型互不干扰、未测过自动沿用 Antigravity / Claude Code / Codex 三巨头定期维护的内置最优解），内置广义 EOQ 预测公式 `computeGeneralizedEoqPrediction`（含 200K 悬崖、中小窗口与谷底稳健三道护栏）及零额外消耗的本机实盘遥测汇总 `summarizeModelTraceTelemetry`；重构 `rollover.ts` 跨段提示词为严格由静到动（将身份、SOP 中枢索引与固定纪律置顶于段 ID、热上下文与接力棒之前），段内仍 100% 字节冻结、跨段大幅压缩冷启重写税；后端新增 `POST /api/token-optimization/open-calibrator` 幂等复用单例隐藏通讯录搭档「Token 省流校准师」（`inContacts: false`），「省流与账单」底部收敛为现状 + 黑盒说明 + **「一键复测优化」** 极简闭环（`FEAT-20261215-06`）。

- **v0.1.31 — 零云支出通用远程访问底座、独立「手机与远程访问」菜单及外部软件自助对接提示词**：新增 `StaticCompressionCache`（Brotli/Gzip 静态资源压缩，主包从约 1.85 MB 压缩至约 471 KB br）、本机反代/隧道免密越权封堵（`isDirectLoopbackRequest` 识别 `cloudflared` / `frpc` / Tailscale Funnel / `nginx`）、`LanLoginRateLimiter`（`429 + Retry-After` 防爆破）及 `customRemoteUrl` 自定义远程地址扫码配对与 HTTPS `Secure` Cookie（`FEAT-20261215-04`）；将「手机与远程访问」升级为设置独立一级菜单，内置四方案对比指引（Wi-Fi 局域网、Tailscale/EasyTier 虚拟组网、NAS/FRP/Cloudflare Tunnel/Tailscale Funnel 自定义远程地址、向日葵/ToDesk/RustDesk 远程桌面）与防休眠协同；并在「设置 → 模型与通道」底部新增**「想接入其他外部软件 / CLI？」**一键复制提示词卡片（`LlmSettingsDialog.tsx`），全量校准中英双语适配。

- **v0.1.30 — 聊天气泡双向锚点闭环、定时任务零僵尸指针、iOS 模拟器 60fps 原生 MJPEG 推流、内嵌 AgentLimb v0.9.4 及省流账单全卡片联动**：落地聊天气泡双向阅读锚点闭环（`FEAT-20261215-02/03`、`BUG-20261215-08`：未读首条 AI 头像置顶、流式封顶、智能 `↓` 与贴底短暂 `↑`、`localStorage` 持久化）；彻底根治已清理/归档/取消关注房间的僵尸定时诈尸拉回与跨房串人问题，启动自动扫净孤儿定时且右侧栏删除即刻熔断在途任务（`BUG-20261215-09`）；升级 iOS 模拟器侧车直连与 `/api/stream` 60fps 原生 MJPEG 透传（配套 `antigravity-ios-simulator v1.2.0`）及 10s 健康缓存（`BUG-20261215-07`）；内置同步 `vendor/agentlimb v0.9.4`（SSE 3s 瞬断宽限、35s 心跳回收、`upload_file` 动态挂载重试、`javascript_eval` 可控超时）与 `check:core-capabilities` 漂移门禁（`FEAT-20261215-01`）；统一省流与账单页默认对比 `Antigravity` 全卡片联动及隔离运行时只读白名单加固（`BUG-20261215-06`）。

- **v0.1.29 — Chrome 扩展断连精准识别、三方式安装与全态常驻 GitHub 恢复入口、拖拽授权弹窗深浅自适应及开发态热检重载**：修复 `core-capabilities.ts` 在扩展被卸载或停用后受历史 `~/.agentlimb/paired-clients.json` 误判仍显示已连接的问题（暴露 `bridgeRunning` / `liveConnected`，`BUG-20261215-05`）；升级 **设置 → 能力与扩展**（`PluginsDialog.tsx`），未安装/断连时清晰提供「Chrome 应用商店 + GitHub/本地扩展文件夹 + AI 引导」三种方式，已连接或关闭开关时自动收起向导，并在浏览器操控、电脑桌面控制（`cua-driver`）与 iOS 模拟器卡片全态常驻轻量 **Chrome 应用商店 / GitHub** 恢复入口（`BUG-20261215-04`、`BUG-20261215-05`）；修复 `PermissionAssistant.swift`「拖拽授权助手」弹窗卡片在深浅色模式下的动态语义底色适配（`BUG-20261215-03`）；新增开发态 `Cmd + R` 过期后端热检与左轨开发刷新入口（`isDevMode` / `backendStale` + `POST /api/dev/reload-core`，`DEV-20261215-01`）。

- **v0.1.28 — 开箱即用核心操控能力内置、7 菜单极简设置信息架构、macOS 算力红绿灯校准与 iOS 模拟器零空转分级回收**：内核原生整合 **电脑桌面操控（`cua-driver` Universal）** 与 **Chrome 浏览器操控（`AgentLimb`，支持真实配对文件与多端口 `/health` 探测，`BUG-20261215-01`）** 并拉齐外接 CLI 与直连模型 API 双通道，在 `main.swift` 补齐辅助功能与屏幕录制原生权限检测；将设置面板从 9 项收敛重构为 7 项极简结构（`SettingsWindow.tsx`、`SystemDashboardPanel.tsx`、`PluginsDialog.tsx`），统一本机与 AI 权限入口并去重折叠重叠外部 MCP；校准 macOS `load1m` 红绿灯阈值（`2.5×` / `4.5×`）、新增单人保底放行与 `xcodebuild`/`ffprobe` 只读豁免并根治 ACP 权限排队自锁竞态（`BUG-20261215-02`）；升级 iOS 模拟器插件 30s 截图缓存快路径、侧边栏折叠 30s/90s 分级停服归零、`/api/frame` `204` 防复活护栏，并联动上游发布 [antigravity-ios-simulator v1.1.0](https://github.com/hooosberg/antigravity-ios-simulator/releases/tag/v1.1.0)（无头被动模式与 `sim-gate` 无缝热移交）。

- **v0.1.27 — macOS 13+ 双架构通用兼容（M 系列 + Intel）、25 MB 极简瘦身包、12 项发包硬门禁、像素头像内联渲染与全量依赖锁版**：重构 `shells/macos/build-app.sh` 为显式双目标 **Universal 通用二进制**（`arm64-apple-macos13.0` + `x86_64-apple-macos13.0` + `lipo`、`LSMinimumSystemVersion = 13.0`、弱链接 `NSGlassEffectView`），彻底根治高版本构建机 SDK 在 macOS 15 Sequoia 等正常 M 系列及 Intel Mac 上显示禁止符号（🚫）无法安装的致命问题（`BUG-20261214-03`）；剔除内嵌开发期单架构原生包，实现内嵌 Mach-O 归零并将 `Tedcub-macOS.dmg` 由 97 MB 瘦身至 **25 MB**；升级 `main.swift` Node.js >=22.5 跨架构探测引导与 `--self-check` 无头双架构自检，并固化 12 项全链路发布验尸脚本（`scripts/verify-macos-release.mjs`）自动挂载至 `build-dmg.sh`；将 `PersonaAvatar` 由 `<img>` data-URI 重构为带 `useId()` 蒙版隔离的 React 内联 `<svg>`，根治 macOS `WKWebView` 静止侧栏像素头像变空框（`BUG-20261214-02`）；升级切段接力棒全段红线扫描与英文断句保留（修复 10+ 轮长段首轮英文硬约束丢失）、校准 Token 优化页模拟被动压缩对照基线并精修关于页横排更新栏（`BUG-20261214-04`）；全工作区移除 `^` 浮动版本锁死精确依赖并同步输出 `package-lock.json` 与 Windows CI `npm ci` 防漂移（`REL-20261214-01`）。

- **v0.1.26 — 独立「权限管理」治理面板、算力排队秒级唤醒、主管零阻塞交接与 `@` 浮层崩溃根治**：新增独立「设置 → 权限管理」三段式治理面板（`PermissionsSettingsPanel.tsx`，收口新建默认权限、主管每日 30 单软免审及批准后当日免审、默认调度模式、主管新建员工默认权限与在任主管一览），并通过 `/api/rooms/turn-events` 全局 SSE 持久同步异步审批卡（`BUG-20261213-16` / `FEAT-20261213-02`）；升级算力排队空闲即刻 FIFO 秒级唤醒（`waitForResource`）、侧栏与气泡「后台运行 / 算力排队」双态实时码表胶囊及用户 `@` 当轮立即可读授权（`FEAT-20261213-03`）；落地轻量「最后派单指针」与零阻塞 `action="handoff"` 动态改投在途及 `self_check` 终审回执（`supervisor-handoff-plugin.ts`）和员工极简主管标签（`FEAT-20261213-04`）；从根源消除 `@` 搭档浮层 `React Error #185` 死循环黑屏（`BUG-20261214-01`：稳定模块级空数组常量、原始值布局依赖、根节点 `AppErrorBoundary` 兜底与 `overflow: clip`），并将 `@` 浮层提示精简收口为顶部单行（`FEAT-20261214-01`）。

- **v0.1.25 — 新建角色构建期置顶防回弹与侧边栏置顶折叠上限调优**：修复草稿新建搭档首轮 `<persona_init>` 名字/头像生成期间点击置顶会被开轮旧快照帧（`speaker_resolved` / `turn_status` / `aborted`）回弹覆盖的竞态（`BUG-20261213-15`）：后端 `ActiveTurnHub` 新增按 `updatedAt` 协调的 `pickNewerRoomSnapshot` 与 `syncRoom` 实时同步，`engine.ts` 推帧前实时回查 `kernel.getRoom`；前端 `room-status.ts` 新增 `mergeFreshRoomSnapshot` / `mergeFreshRoomList` 结合 `App.tsx` 序列化乐观置顶保护全面收敛 `setRooms`；同步将侧边栏置顶区默认折叠上限 `PINNED_COLLAPSED_LIMIT` 由 `2` 调优至 `5` 并补齐双语提示与前后端回归用例。

- **v0.1.24 — 宿主机算力红绿灯与失控搜索子进程协同治理**：新增跨平台硬件自适应算力红绿灯（`resource-gate.ts` 按 CPU 核数与内存自动计算重算力槽位 `heavySlots`、锁定 `scanSlots = 1`）、绿灯 0 Token / 黄红灯尾部 2 行实况注入插件（`resource-traffic-light-plugin.ts`）以及外接 CLI 与直连模型 API 双通道统一排队/错峰延后机制（`BUG-20261213-14`）；`scripts/detach.mjs` 启动长任务自动登记跨房共享 `runtime-jobs.json` 账本并同步暴露于 `/api/health`；`process-guard.ts` 与 `agy-acp-client.ts` 新增累计 CPU ≥75s 的失控递归 `grep`/`find` 子进程精准回收与 turn 结束空闲清扫。

- **v0.1.23 — 定时任务双轨分流、内联秒表胶囊、`.app` 包访达精准定位、`SOP.md v0.3.12` 正式内嵌与上游同步硬门禁**：新增 `isProgrammaticWaitTask` 双轨分流规则（AI 短时 `once+execute` <= 5h 与 `self_check` 完结即回收，与长周期/人工定时任务彻底隔离，`BUG-20261213-10`）；将等待倒计时收拢为 AI 回复下方的极简内联秒表胶囊与侧边栏呼吸动效（`BUG-20261213-11`、`BUG-20261213-13`），支持点击直达右侧高亮卡片并去除右上角弹窗打扰；修复 macOS `.app` 等复合文件包预览误判及点击「打开所在文件夹」却误启动应用的问题（`BUG-20261213-12`，统一走 `selectFile` / `open -R` 在访达定位选中）；正式将 `SOP.md v0.3.12`（`93bcfa1`）打入双端发行包，并在 `build-dmg.sh` 与 `export-oss.mjs` 前置 `sync-sop-core.mjs --check` 上游内核对齐门禁。

- **v0.1.22 — Token 优化与 API 等价市值账单、局域网手机端（PWA）与 DarkWake 免疫防休眠、系统自适应语言、跨房记忆隔离及 Mac 关窗重开加固**：左侧主导航轨新增全屏 **Token 优化与用量账单**视图（`TokenOptimizationStage.tsx`、`model-token-profile.ts`），支持按模型自动匹配分段甜点区、与官方客户端省流对比仪表盘及每日消耗曲线，并将免费聚合池与本地 Ollama 等全部用量统一按官方 API 等价市值呈现；新增默认关闭、扫码 + 6 位访问码鉴权的**局域网手机端访问**（`lan-access.ts`、`MobileNavDrawer.tsx`、PWA 主屏模式）并联动 DarkWake 免疫的 Mac 插电防休眠策略；界面语言新增**跟随系统（自适应）**并补齐诊断面板与本地通道英文适配；修复 macOS 关窗后点 Dock 图标闪退与内核自重启断连自愈（`main.swift`），加固 `hot-context.ts` 跨房 `topic` 隔离（多目录与宽容器防护、`hits <= 24` 封顶、过滤工具链/过程媒体与 Windows 噪声路径）并同步 `SOP.md` 僵尸活跃任务检测（`BUG-20261213-09`），修正真首包 `ttftMs` 统计与多工具长回合诊断阈值。

- **v0.1.21 — 三层跨房权限、双通道工具单一真源、回合内水位接力、回收站统一与苹果公证直装发布**：新增唯一跨房权限闸门（`room-access.ts`，老板 Root / 主管 Sudo / 员工 User 三层）并由 MCP 与原生工具双通道共用，新增主管专用 `tedcub_workspace` 单向派单、多主管平等会商护栏、主管红框头像与升降职、侧栏统一激活排序及深色模式 75 处补全；合并 `mcp-bridge.ts` 与直连 `tools.ts` 为唯一 `tedcub_*` 工具面并补齐受控 `run_command`；落地回合内水位接力（`turn-watermark.ts` 携带推理结论与已读/已改文件清单换段、触顶 0-工具收尾汇报）、有界防中断续跑、`tedcub_restart_core` 空闲平滑自重启与 `scripts/detach.mjs` 独立后台脱离器；统一聊天隐藏与回收站三层机制（批量 `trash`/`restore` 与温和提示文案），修复 `@` 浮层滚动穿透，新增 `Esc` 中止二次确认与 `ms → s → Xm XXs → Xh XXm XXs` 耗时进位；同时升级 `Tedcub-macOS.dmg` 为 **Developer ID 签名 + 苹果公证装订**直装免拦截包（含内嵌资源零路径/零密钥验尸与设置页隐藏内部原始 Bundle ID）。

- **v0.1.20 — 默认保底工作目录、定时状态徽标与独立产品单向导流**：新增跨平台默认保底工作目录解析（优先系统「文稿/Tedcub」，遇 macOS TCC 权限拦截时静默退回 `~/Tedcub`），保持按房权限收敛与 System 前缀 KV 缓存零抖动；定时插件新增当天/过期状态徽标并过滤已完成内部 `self_check` 噪声；精简通用设置与插件弹窗文案，并在关于页、欢迎引导底栏与双语 README 补齐同作者 Mac 效率工具单向导流与 UTM 归因。

- **v0.1.19 — 无损原地自动更新与双端用户数据彻底隔离**：彻底统一 macOS 用户数据目录为 `~/Library/Application Support/Tedcub/data`（消除开发包与正式内嵌包切换导致的数据错位，内置一次性无损迁移兜底）；后端优先加载数据目录内的持久化 `.env`，确保自定义配置跨版本升级不丢失；升级 `TedcubUpdater.swift` 与服务端优雅停服链路（`kernel.dispose()` 关闭 SQLite + 更新前自动在 `update-backups/` 留存最近 3 份核心快照 + 同步等待后端进程退出释放端口后仅原子替换 `.app` 程序本体）；同步统一 Windows 备用脚本 `Start-Tedcub-Web.bat` 与 `Tedcub.exe` 共用 `%APPDATA%\Tedcub\data`，确保双端升级零数据丢失。

- **v0.1.18 — Windows 10/11 原生桌面端、双端自动发包、大图与 PDF 自由平移缩放及贡献者鸣谢**：合入社区开发者 [@q5146242431](https://github.com/q5146242431) 贡献的原生 **Windows 10/11 WebView2 桌面壳**（PR [#1](https://github.com/hooosberg/tedcub/pull/1)，含 Win32 Job Object 进程树防孤儿与 `SetThreadExecutionState` 防休眠），加固 Windows `.cmd`/`.bat` 传参安全（`resolvePlatformSpawn`），新增 GitHub Actions 云端自动构建与挂载 `Tedcub-Windows-x64.zip` 便携包流水线；升级侧栏图片/SVG 与 PDF 预览为 1:1 光标锚定捏合缩放与抓手四向平移（`usePanZoomViewport`）；并在 **「设置 → 关于」** 新增「致谢贡献者」与 GitHub 主页直链。

- **v0.1.17 — 目标感知死循环护栏与多标签浏览器操作防误杀**：重构 `TurnProgressMonitor`，将 `computer`、`browser_batch`、`tab_activate` 及桌面键鼠操作纳入推进信号，把 `javascript_eval` 移出纯等待黑名单并增设输出停滞与目标重复度校验（彻底消除跨多标签正常网页运营时的误熔断，同时仍精准拦截停滞空转）；在 `formatToolDetail` 中保留 MCP 紧凑目标标识（`tabId` / `action` / `ref` / `selector` / `browser`），区分跨目标探测容错与同目标死磕熔断，并降噪 `read_file` 越界只读试探报错。

- **v0.1.16 — 结构化工具报错透传与 AgentLimb 协同升级**：重构 ACP `extractToolOutputPreview` 与 CLI `truncatePreview`，递归保留对象/数组型工具报错（`content[].text`、`error.message`、`_meta.error`、`rawOutput.isError`），消除时间轴与诊断日志空白红错吞字问题；补充折叠时间轴兜底摘要并同步静态规则 `ref` 传参规范（联调适配 AgentLimb `v0.9.1`）。

- **v0.1.15 — 意图级 `[x]` 护栏单次跳过自动续跑、死循环熔断、3 小时+ 接力与 `SOP.md v0.3.11`**：将 `trails [x]` 重构为精准行为意图边界并支持 ACP 同会话自动跳过续跑；新增通用黑盒 `TurnProgressMonitor` 熔断器（拦截重复相同报错与无进展轮询空转，活跃长任务支持柔性续期）；升级 `self_check` 至 24–48 跳并引入唤醒前 0-Token 本地 PID/日志体检；消除探测误报红叉与内部 `output.txt` 噪声卡片；同步内置 `SOP.md v0.3.11` 内核。

- **v0.1.14 — 多阶段通道探活熔断、流式断点无缝还原与六层架构检视器**：将单一超时切模型升级为行业标准多阶段连通性探活与熔断健康引擎（`healthy` / `flaky` / `cooling` / `unavailable`，支持多轮退避重试与半开复检，避免上游短期波动误切模型），并在模型设置页新增一键通道健康评估；新增轻量 SQLite 流式轮次断点落盘（`inflight-recovery`），切房或刷新重连秒级还原已输出正文与思考瀑布流（不再从头重播）；精修执行态分类避免探活/工具自愈被误报为异常；重构插件与架构面板对齐 Tedcub 六层拓扑；校准 `@` 提及置顶与实时运行态排序。

- **v0.1.13 — PDF 自适应预览、MCP 排障增强、切段防误触发与本地安全加固**：新增基于 `pdfjs-dist` 的右侧分栏/全屏自适应最大宽度 PDF 预览器；补全 `tedcub-memory` MCP 多别名容错（`tedcub_register_asset` 等）、`file://` + `#L行号` 路径兼容与 `tool-errors.jsonl` 诊断过滤面板；加固外接 CLI 累计流量水位归一化与禁用 `/compact` 提示规则；优化侧栏置顶折叠与运行态排序；默认锁定 `127.0.0.1` 回环监听、限制本机 CORS 并扩充敏感密钥路径拦截。

- **v0.1.12 — 预编译低功耗内核、macOS 原生音频桥接、关于页更新与群聊 `@` 智能统筹**：后端预编译为单文件 `dist/server.mjs`（去除常驻 `tsx` / `esbuild` 空转进程、核心内存直降 47.7%、闲置零周期唤醒），收紧 `agy acp` 守护池（75s / 1 进程 + 休眠前清理）并解除 `coreaudiod` 防休眠锁与后台零帧降频；新增 macOS 原生 `NSSound` 提示音桥接、HTTP `206` Range 音频流与 WebAudio 停滞自愈；重构关于页内联检查更新与左下角更新红点；建群列表对齐聊天热度排序、打通轻量聚合群解散原位回归、`@` 默认多选（单选粘性 / 多选一次性释放）与 `@所有人` 单线主控三态自决（直答 / 聚焦 `tedcub-review` 会审+主控汇报 / `tedcub-squad` 任务脑图）。
- **v0.1.11 — 四象限模型分类校准**：将 **Ollama** 明确移出自动保底池，划归独立 **「离线本地模型」** 分区，避免本地小模型在有网环境下抢占 **9Router → ZenGate** 在线保底链。
- **v0.1.10 — 模块化按房路由、按房授权、防休眠开关与外接 iOS 插件**：上线按房独立「模块 + 模型」路由与单页「模型与上下文」；新增外接 CLI 开启前体检、多跳在线代答、全局至少保留 1 个可用 AI 保护；默认权限收紧为 `readonly` 并接入输入框旁三档权限胶囊；新增单对话右上角防休眠自动复位开关（`caffeinate -i`）、外接按需 `ios-simulator` 插件、`agy` 20 模型全集（含 `xhigh`）与刷新重连最新回复同步。
- **v0.1.9 — 内置免费聚合器与单按钮 Auto-Bootstrap**：接入 **9Router** 作为首选免费本地聚合器，串联 **ZenGate** 双路免费兜底；落地 **Ollama** 纯 CLI 按需懒启停（闲置零功耗、自动过滤失效模型、输入框原生 `ollama pull`）与单按钮自动引导面板。
- **v0.1.7 – v0.1.8 — 双模定时插件、法器提示音与桌面工作台精修**：新增 SQLite 持久化定时调度（`once`/`interval`/`cron`，区分零消耗通知与唤醒执行）、CC0 禅意法器提示音、CJK 中文全角标点加粗补全、拖放路径直传、紧凑缩略图及窄栏自研视频控制条。
- **v0.1.5 – v0.1.6 — 内核运行指纹平滑重启与截屏技能**：新增 `/api/health` 旧核空闲自动重启与零隐私 `app-screenshot-studio` 截屏技能，优化删除安全策略精准度。
- **v0.1.1 – v0.1.4 — 通用黑盒省流、DAG 波次与按需跨聊**：落地 60k/90k 切段与冻结 System 前缀（KV 缓存命中 87%–88.4%）、三档工具按需加载（初始 17 工具档 -71%；现 20 工具档为 -83.5%）、DAG 并发波次、`@群聊` 实时进度引用与全宽对称排版。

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
      <img src="./docs/assets/token-opt-zh.png" alt="Tedcub Token 优化仪表盘与模型自动匹配" /><br />
      <sub><strong>3. Token 优化与模型分段甜点区</strong> — 按当前模型自动匹配最佳切段阈值，直观对比官方客户端净省比例与每日消耗曲线。</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/usage-bill-zh.png" alt="Tedcub 用量账单与官方 API 等价市值统计" /><br />
      <sub><strong>4. 用量账单与官方 API 等价市值</strong> — 精确统计新鲜输入、KV 缓存命中与输出，免费/本地模型同样折算官方 API 等价市值。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/mobile-companion-zh.png" alt="Tedcub 局域网手机端扫码访问与 iPhone PWA" /><br />
      <sub><strong>5. 局域网手机端（扫码直连 / PWA）& 防休眠</strong> — 按需开启后用 iPhone 相机扫码配对，插电自动保活不断连、合盖/拔电安心休眠。</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/dmg-installer.png" alt="Tedcub macOS 精装 DMG 安装窗口" /><br />
      <sub><strong>6. 苹果公证精装 macOS 银色安装盘</strong> — Developer ID 签名公证免拦截，拖入 Applications 即完成安装。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/welcome-prompt-en.png" alt="单页模型管控与 AI 运维提示词" /><br />
      <sub><strong>7. 单页模块化管控 & 外部 AI 运维</strong> — 四类通道一目了然，随时按房切模型，或复制一行提示词交给外部 AI 安装插件与升级。</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/windows-desktop-preview.png" alt="Tedcub Windows 11 原生 WebView2 桌面端实拍" /><br />
      <sub><strong>8. Windows 10/11 原生 WebView2 桌面端</strong> — 轻量原生 <code>Tedcub.exe</code>，支持解压即用便携包，像素搭档与原生标题栏开箱即顺手。</sub>
    </td>
  </tr>
</table>

---

## 10 秒快速上手（macOS & Windows）

1. **前置条件**：电脑已安装 **Node.js 22+**（macOS 自动兼容 Homebrew / `nvm` / `volta` / `fnm` / `mise` / `asdf`；Windows 支持官方安装包 / `winget` / `nvm-windows` / `volta`，并复用系统内置 **Microsoft Edge WebView2 Runtime**）。直接接管你已有的 `Claude Code`、`Codex`、`OpenCode`、`Antigravity`、独立 API 或离线 `Ollama CLI`；暂时没有付费会员也能先用内置测试级免费网关试玩。
2. **安装打开（macOS & Windows 双端平权）**：
   - **macOS（Apple 芯片 & Intel）**：
     ```bash
     brew install --cask hooosberg/tap/tedcub
     ```
     或直接下载 [**`Tedcub-macOS.dmg`**](https://github.com/hooosberg/tedcub/releases/latest/download/Tedcub-macOS.dmg)（苹果签名公证免拦截），打开银色安装盘，把 **Tedcub** 拖进 **Applications** 启动。
   - **Windows 10/11（64 位）**：下载 [**`Tedcub-Windows-x64.zip`**](https://github.com/hooosberg/tedcub/releases/latest/download/Tedcub-Windows-x64.zip) 解压后双击 **`Tedcub.exe`** 直接运行（原生 WebView2 轻量壳，零 Electron 膨胀；也支持克隆源码跑 `npm install && npm run desktop:windows` 原地编译）。详见 [shells/windows/README.md](./shells/windows/README.md)。
3. **一键自动配置并启动**：打开后可随时切换 **EN / 中文**，点欢迎页 **「一键自动配置并启动」** 即可自动完成：
   - 扫描本机已登录的外接 CLI（`claude` / `codex` / `opencode` / `agy`），免填额外 API Key；
   - 顺带探测本机离线 **Ollama CLI**（断网专用）；
   - 如需先零成本试玩，可按需一键安装内置测试级免费网关（**ZenGate** / **9Router**）。
4. **按房热切与权限控制**：聊天框左下角随时按当前房间切换 **渠道 + 模型** 和 **只读 / 审批 / 全自动** 三档权限；打开 **「设置 → 模型与通道」** 即可增配独立 API 或接入外部 MCP。

---

## 远程访问与手机连接指南（主机 + 手机配置）

无需公网 IP、无需路由器端口映射、也不用额外常开一台 Linux 主机，出门切 5G 就能用手机随时指挥家里的 Tedcub 写代码、盯进度、批授权：

- **在家同一 Wi-Fi（30 秒直连）**：打开 **「设置 → 局域网与手机访问」** 开启开关，把防休眠设为 **仅插电时（AC Only）**（插电不断联、拔电正常休眠），手机扫码输入 **6 位访问码** 并 **添加到主屏幕**，即可获得无地址栏的全屏 PWA 体验。
- **出门 5G 零公网 IP 远程直连（实测 ~22 MB 内存 · 0.0% 空闲 CPU）**：在主力 Mac 上以纯用户态子网代理模式（`no_tun = true`，不建虚拟网卡、不改路由表、免 `sudo`、不与本机分流规则冲突）部署开源 [**EasyTier**](https://github.com/EasyTier/EasyTier)，同时导出家庭网段（如 `192.168.1.0/24`）和防撞网段映射别名（`10.126.1.55/32 -> 192.168.1.55/32`），在家和出门用同一套地址，咖啡厅 Wi-Fi 撞段也能秒切备用地址。
- **专为 5G 弱网根治提速（`v0.1.50+`）**：服务端动态 Brotli/Gzip 压缩 + 列表/详情投影瘦身 + SQLite 历史死快照清理，实测 155 个房间的 `/api/rooms` 首屏从 **12.51 MB 直降至 102.9 KB（Brotli，降幅 99.2%）**，配合 EasyTier 的 `Zstd` 压缩与 `KCP` 代理，蜂窝网络同样秒开。
- **可选桌面控屏兜底**：日常 90% 操作在手机 Tedcub 聊天窗完成，偶尔需要点系统弹窗时，直接通过同一加密私网连 macOS 原生 **屏幕共享（VNC 5900）** 即可。
- **事无巨细主机 + 手机配置教程（可直接抄模板）**：详见 [**`docs/REMOTE_ACCESS.zh-CN.md`**](./docs/REMOTE_ACCESS.zh-CN.md)（[English Guide](./docs/REMOTE_ACCESS.md) · [官网完整图文复盘](https://hooosberg.com/blog/tedcub-remote-access-easytier-guide/)）。

---

## 与 SOP.md 的生态关系与架构

```mermaid
flowchart LR
    U["用户（桌面聊天界面）"] <--> TC["Tedcub 桌面操作系统<br/>按房路由 · 像素群聊 · 任务脑图"]
    TC <--> SK["SOP.md 底层协议内核<br/>github.com/hooosberg/SOP.md<br/>稀疏激活 · trails.log · run.yaml"]
    TC <--> PI["Pi Agent Core + 按房权限闸门<br/>SQLite 存档 · 分段交接棒 · 只读默认"]
    PI <--> AI["四象限 AI 引擎<br/>9Router · ZenGate · agy/claude/codex/opencode · API · Ollama（离线）"]
```

---

## 技术分享：无损省流聊天机制 × U 型成本曲线与 KV 缓存优化

> **无需手动 `/compact` · SQLite 原文无损存档 · 60k/90k 有界切段**
> 传统 AI 客户端要么让用户手动敲 `/compact` 压缩，要么在对话中途对历史做有损摘要压缩，容易丢细节或卡死界面。**Tedcub 两种都不用**——用户看到的是永远不断片的完整原话时间轴（全部原文落盘本地 SQLite）；后台则通过**「前缀字节锁死 + 双轨水位计 + 60k/90k 无感切段 + <5ms 接力棒」**四步机制，在 550 次工具调用实盘中让总吞吐直降 **48%–57%**（0% 撞 ≥200k 悬崖）、段内跨轮 KV 缓存命中率恢复至 **87.0%–88.4%**。

### 前后台双层视角：用户无感不断片，后台默默省钱

```mermaid
flowchart TB
    subgraph Front["上层 · 你看到的聊天窗口（永远不断片，不做有损压缩）"]
        direction LR
        T1["第1轮：查代码"] --> T8["第8轮：跑测试"] --> T9["第9轮：做网页（无缝衔接）"]
    end
    subgraph Back["底层 · 1:1 模型分段（60k 任务间隙 / 90k 硬线静默换段）"]
        direction LR
        S1["seg_001 · 64.2k 封箱<br/>原文永久存进本地 SQLite"] -->|"1–3ms 接力棒 + 最后2轮原话"| S2["seg_002 · 从 ~23k 起飞<br/>新 CLI Session + 锁死新前缀"]
    end
    Front -. "静默映射（无需手动 /compact）" .-> Back
```

### 一步步看懂这套机制（Markdown 图解版）

**第一步 · 前缀字节锁死 + 动态状态追尾（KV 命中 `0.0%` → `88.4%`）**
大模型 Prefix Cache 要求从第 0 个字节开始严格一致。Tedcub 把每轮变化的步骤进度、12 条 LRU 封顶资产（此前曾涨到 121 条 / 1.4 万字）和动态 SOP 激活块统一踢到末尾 `dynamicTurnContext`，确保整段头部一字不改：

```text
Prompt 布局：[ 🔒 冻结人设与 SOP ] + [ 🔒 只增不改历史对话 ] + [ ⚡ 尾插状态 + 新问题 ]
             └──────────────── 88.4% 复用 KV 缓存 ─────────────────┘   └── 只算这 ~11.6% ──┘

真实 ACP 单轮未缓存输入对比：
改造前（动态状态放第0字节）  ████████████████████  31,416 tok  (0.0% 命中 · 耗时 8.30s)
Tedcub 第2轮（头部锁死）     ██                     2,941 tok  (87.0% 命中)
Tedcub 第3轮（头部锁死）     █                      2,679 tok  (88.4% 命中 · 耗时 2.77s, 提速 67%)
```

**第二步 · 双轨黑盒水位计（外接 CLI 首轮误切率 `98.0%` → `3.9%`）**
外接黑盒 CLI（`agy` / `claude` / `codex` / `opencode`）上报的 `inputTokens` 往往是单轮内部几十次工具调用的**累计总流量**。Tedcub 区分直连 API（`per-step`）与外接 CLI（`turn-cumulative` 按 `toolCount + 1` 折算真实水位），彻底消除误切：

```text
单轮真实窗口 vs 假累计流量（39 次工具调用）：
CLI 原生累加值               ████████████████████  171.0k tok  (假溢出 -> 误触发切段)
Tedcub ÷ (39 + 1) 折算       ███████                61.5k tok  (真实窗口水位)

51 轮真实历史回放（v0.1.26 首轮误切率）：
改造前                       ████████████████████  98.0% (50/51 轮误切)
Tedcub（防抖 + 120k 防爆线） █                      3.9% (2/51 原始 · 暖续复用 64.7%，冷启动省 ~85.8 万 tokens)
```

**第三步 · U 型等效成本曲线（为什么偏偏选 `60k 软切 / 90k 硬切`）**
基于 **5 个真实多步工作流、共 3,241 步**的执行样本（平均每步增长 `g = 2,139 tokens/步`，冷启动底座 `21,651 tokens`），我们测出了一条清晰的**U 型等效成本曲线**：

<p align="center">
  <img src="./docs/assets/context-kv-u-curve.png" alt="Tedcub 上下文 U 型成本曲线与跨轮 KV 缓存实测对比图" width="940" />
</p>

1. **左墙（`<35k` 切段太早）**：每轮全价重算冷启动输入，跨轮 KV 缓存复用率直接归零（`0%`）。
2. **右墙（一直不切）**：550 次工具调用下平均窗口涨到 `161k–225k`（峰值 `277k–364k`），**32%–60%** 的步骤撞上 `>=200k` 双倍扣额悬崖，总吞吐飙到 **4,677 万–5,763 万 tokens**。
3. **甜点区（`50k–90k`，默认 `60k 软切 / 90k 硬切`）**：撞 `>=200k` 悬崖降到 **0%**，550 次工具调用总吞吐直接砍半：

```text
550 次工具调用总吞吐对比（生产实盘对照）：
单会话硬扛上限（60% 撞 200k）       ████████████████████  5,763 万 tokens
单会话硬扛下限（32% 撞 200k）       ████████████████      4,677 万 tokens
Tedcub 分段实盘（改造前均窗~40k，0% 撞 200k） ████████     2,454 万 tokens  (总吞吐 -48% 至 -57%)
```

**第四步 · 低于 5ms 的确定性交接棒 + 三档工具按需加载（`-83.5%`）**
切段瞬间同步从工具记录与房间状态提取修改路径、拍板决策与中英双语红线约束（耗时 `0.35–2ms`，替代阻塞 `2.4–5.3s` 的同步大模型摘要，润色放到后台异步完成）；自管通道按 `chat`（3 工具）/ `work`（13 工具）/ `full`（20 工具）按需加载：

```text
切段后处理耗时对比：
同步 LLM 摘要（阻塞界面）     ████████████████████  2,436–5,280 ms (界面卡顿等待)
Tedcub 确定性接力棒           ▏                     0.35–2 ms (提速 >99.9%，零阻塞)

三档工具按需加载（v0.1.26 Schema 体积）：
chat 档（3 个工具）           ███                   Schema 体积直降 83.5%
work 档（13 个工具）          █████████████         常规代码读写与文件编辑
full 档（20 个工具）          ████████████████████  复杂 SOP 多步编排
```

| 实测维度（脱敏汇总指标） | 改造前 / 原生单会话基线 | Tedcub 实测验证（`v0.1.26`） | 实测变化 |
| :--- | :--- | :--- | :--- |
| **550 次工具调用总吞吐** *(生产实盘)* | `4,677 万–5,763 万` tokens（`32%–60%` 撞 >=200k） | `2,454 万` tokens（`0%` 撞 >=200k，改造前均窗 ~40k） | 总吞吐 **-48% 至 -57%** |
| **51 轮真实历史回放** | `98.0%`（50/51）首轮误切 | `3.9%`（2/51）原始切段，暖续复用 `64.7%` | 仅冷启动输入省 **~85.8 万** tokens |
| **真实 ACP 前缀缓存恢复**（`N=3`） | `0.0%` 改造前 Bug（未缓存 `31,416`） | **`87.0%` / `88.4%`**（未缓存 `2,941` / `2,679`） | 未缓存输入 **-86.4% 至 -87.6%** |
| **稳态响应速度与交接棒留存** | `8.30s` 冷启 / `2,436–5,280ms` 同步总结 | **`2.77s`** 热续 / **`0.35–2ms`**（20/20 留存） | 响应提速 **67%**，后处理降 **>99.9%** |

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

## 社区与外部生态（GitHub Discussions）

Tedcub 软件本体死守极简内核、绝不硬塞行业模板；所有真实玩法、纯文本 SOP 配方与外部扩展统一沉淀在 **[GitHub Discussions](https://github.com/hooosberg/tedcub/discussions)**：

- **📣 [Announcements](https://github.com/hooosberg/tedcub/discussions/categories/announcements)** — 版本发布、路线里程碑与官方动态
- **🙌 [Show & Tell (SOP Workflows)](https://github.com/hooosberg/tedcub/discussions/categories/show-tell-sop-workflows)** — 晒你的纯文本 `SOP.md` 配方、多搭档班底与真实日常工作流
- **🔌 [Plugins & Adapters](https://github.com/hooosberg/tedcub/discussions/categories/plugins-adapters)** — MCP 工具、CLI/模型适配、外部扩展与内核原语建议
- **🙏 [Q&A](https://github.com/hooosberg/tedcub/discussions/categories/q-a)** — macOS / Windows 安装排障、CLI 权限配置与使用问答

---

## 相关生态、贡献者与开源协议

- **联合技术报告（v3.1）**：[《当程序性长期记忆遇上有界上下文经济学：`SOP.md` 与 `Tedcub` 的双向协同设计》](./paper/SOP_Tedcub_Technical_Report_CN.md)（[English](./paper/SOP_Tedcub_Technical_Report_EN.md) · [网页学术版](https://hooosberg.com/sop/report/?utm_source=tedcub&utm_medium=readme) · [Zenodo DOI: `10.5281/zenodo.25184179`](https://doi.org/10.5281/zenodo.25184179) · [可复现基准脚本 (`paper/`)](./paper)）
- **底层协议、具身兄弟仓与配套执行端**：[**SOP.md**](https://github.com/hooosberg/SOP.md)（工作流契约、`trails.log` 避坑路由、6 层抗投毒治理与断点续跑规范） · [**Tedcub Robot**](https://github.com/hooosberg/tedcub-robot)（真物理 MuJoCo 具身智能工作台与三赛道基准 · [产品页](https://hooosberg.com/apps/tedcub-robot/?utm_source=tedcub&utm_medium=readme)） · [**AgentLimb**](https://agentlimb.com/?utm_source=tedcub&utm_medium=readme)（[GitHub](https://github.com/hooosberg/AgentLimb)，MIT 开源浏览器 MCP 插件） · [**Tedcub 中文官网**](https://tedcub.hooosberg.com/zh?utm_source=tedcub&utm_medium=readme) · [**AI 自动化实战课（¥549 合集）**](https://hooosberg.com/courses/?utm_source=tedcub&utm_medium=readme)
- **专属离线本地模型（`Tedcub-9B`）**：[**`hooosberg/tedcub-9b`**](https://github.com/hooosberg/tedcub-9b)（[Hugging Face 权重](https://huggingface.co/hooosberg/tedcub-9b)，Apache-2.0）— 基于 `Qwen/Qwen3.5-9B`（`bf16` LoRA → `Q4_K_M` GGUF，`5.43 GiB`）针对 Tedcub 完整长骨架、`SOP.md`（`run.yaml` / `trails.log`）与 `AgentLimb` 工具调用专项微调（`num_ctx 16384`，16 GB Apple Silicon 实测约占 5 GB 显存），一键运行：`ollama run hf.co/hooosberg/tedcub-9b:Q4_K_M`。
- **同作者生态项目与桌面工具**：
  <table>
    <tr>
      <td width="25%" align="center" valign="top">
        <a href="https://github.com/hooosberg/tedcub-robot">
          <img src="https://raw.githubusercontent.com/hooosberg/tedcub-robot/main/docs/assets/tedcub-robot-icon.png" alt="Tedcub Robot" width="60" height="60" />
        </a><br />
        <strong><a href="https://github.com/hooosberg/tedcub-robot">Tedcub Robot</a></strong> · <a href="https://hooosberg.com/apps/tedcub-robot/?utm_source=tedcub&utm_medium=readme">产品页</a><br />
        <sub>基于 <code>SOP.md</code> 的真物理 MuJoCo 具身智能实验工作台（Apache-2.0）。</sub>
      </td>
      <td width="25%" align="center" valign="top">
        <a href="https://needlevox.hooosberg.com/zh?utm_source=tedcub&utm_medium=readme">
          <img src="https://needlevox.hooosberg.com/product-icons/needlevox.png" alt="轻声说 NeedleVox" width="60" height="60" />
        </a><br />
        <strong><a href="https://needlevox.hooosberg.com/zh?utm_source=tedcub&utm_medium=readme">轻声说 NeedleVox</a></strong> · <a href="https://github.com/hooosberg/NeedleVox-App">GitHub</a><br />
        <sub>Vibe Coding 极速离线 Mac 语音录入工具（~4 MB 本机运行）。</sub>
      </td>
      <td width="25%" align="center" valign="top">
        <a href="https://leantake.hooosberg.com/zh?utm_source=tedcub&utm_medium=readme">
          <img src="https://leantake.hooosberg.com/product-icons/leantake.png" alt="恰录 LeanTake" width="60" height="60" />
        </a><br />
        <strong><a href="https://leantake.hooosberg.com/zh?utm_source=tedcub&utm_medium=readme">恰录 LeanTake</a></strong> · <a href="https://github.com/hooosberg/LeanTake-App">GitHub</a><br />
        <sub>零等待 Mac 轻量录屏与免费虚拟摄像头工具（4.6 MB）。</sub>
      </td>
      <td width="25%" align="center" valign="top">
        <a href="https://trekreel.hooosberg.com/zh?utm_source=tedcub&utm_medium=readme">
          <img src="https://trekreel.hooosberg.com/product-icons/trekreel.png" alt="途影 TrekReel" width="60" height="60" />
        </a><br />
        <strong><a href="https://trekreel.hooosberg.com/zh?utm_source=tedcub&utm_medium=readme">途影 TrekReel</a></strong> · <a href="https://github.com/hooosberg/TrekReel">GitHub</a><br />
        <sub>4 色 3D 打印地形浮雕、GPX 路线海报与 4K 轨迹电影工作台。</sub>
      </td>
    </tr>
  </table>
- **贡献者致谢**：特别感谢 [**xin (@q5146242431)**](https://github.com/q5146242431)（[PR #1](https://github.com/hooosberg/tedcub/pull/1)）、[**Mason (@korrachung)**](https://github.com/korrachung)（[Issue #2](https://github.com/hooosberg/tedcub/issues/2)、[Issue #4](https://github.com/hooosberg/tedcub/issues/4)）与 [**Beton (@Beton99)**](https://github.com/Beton99)（[Issue #5](https://github.com/hooosberg/tedcub/issues/5)）。
  <p>
    <a href="https://github.com/hooosberg"><img src="https://github.com/hooosberg.png?size=64" width="44" height="44" alt="hooosberg" /></a>
    <a href="https://github.com/q5146242431"><img src="https://github.com/q5146242431.png?size=64" width="44" height="44" alt="xin (@q5146242431)" /></a>
    <a href="https://github.com/korrachung"><img src="https://github.com/korrachung.png?size=64" width="44" height="44" alt="Mason (@korrachung)" /></a>
    <a href="https://github.com/Beton99"><img src="https://github.com/Beton99.png?size=64" width="44" height="44" alt="Beton (@Beton99)" /></a>
  </p>
- **开源协议**：本项目采用 [MIT 协议](./LICENSE) 开源。
- **鸣谢清单**：完整第三方开源组件与许可证请查阅 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)（包含 Pi Agent Core、SOP.md、DiceBear Pixel Art 像素头像、Hono、React、Radix UI、Tailwind CSS、Lucide 等）。
