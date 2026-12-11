<div align="center">
  <img src="./docs/assets/tedcub-icon.png" alt="Tedcub App Icon" width="112" height="112" />
  <h1>Tedcub</h1>
  <p><strong>Bring-Your-Own-AI, Local-First Desktop Chat OS — The Flagship Reference App of <a href="https://github.com/hooosberg/SOP.md">SOP.md</a></strong></p>
  <p>
    <a href="https://github.com/hooosberg/tedcub/releases/latest"><img src="https://img.shields.io/github/v/release/hooosberg/tedcub?label=Release&color=111827" alt="Latest Release" /></a>
    <a href="https://github.com/hooosberg/tedcub/releases/latest/download/Tedcub-macOS.dmg"><img src="https://img.shields.io/badge/macOS-Download%20DMG-0ea5e9?logo=apple&logoColor=white" alt="Download macOS DMG" /></a>
    <a href="https://github.com/hooosberg/SOP.md"><img src="https://img.shields.io/badge/Powered%20by-SOP.md%20v0.3-10b981" alt="Powered by SOP.md" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-555555" alt="License: MIT" /></a>
    <img src="https://img.shields.io/badge/Language-EN%20%7C%20%E4%B8%AD%E6%96%87-6366f1" alt="Bilingual EN / 中文" />
  </p>
  <p>
    <strong>English</strong> ·
    <a href="./README.zh-CN.md">简体中文</a> ·
    <a href="https://github.com/hooosberg/tedcub/releases/latest">Download macOS DMG</a> ·
    <a href="https://github.com/hooosberg/SOP.md">SOP.md Protocol Core</a> ·
    <a href="./THIRD_PARTY_NOTICES.md">Open-Source Notices</a>
  </p>
</div>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/hero-squad-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/hero-squad-light.png" />
    <img src="./docs/assets/hero-squad-light.png" alt="Tedcub Multi-Agent Group Chat with Pixel Avatars & Live Task Map" width="940" />
  </picture>
</p>

> **Built on [SOP.md](https://github.com/hooosberg/SOP.md)** — While **[SOP.md](https://github.com/hooosberg/SOP.md)** defines the open plain-text workflow contract, bounded time-decaying routing memory (`trails.log`), and resumable execution checkpoints (`run.yaml`), **Tedcub** is its real-world desktop reference implementation: turning multi-agent SOP orchestration, segmented memory, and explicit human approval gates into an everyday chat workbench.

---

## Why Tedcub?

Most AI chat apps lock you into one vendor's model subscription, drown long sessions in context bloat, or hide agent execution inside opaque terminal logs. **Tedcub** flips the model:

| Capability | What Tedcub Does |
| :--- | :--- |
| **Zero-Friction 10-Second Setup** | Ships with **no locked-in models**. One-click **Auto-Bootstrap** detects your installed AI CLIs and wires the 2-tier free fallback chain (**9Router → ZenGate**), with live terminal setup progress and single-page model management. |
| **Multi-Way Modular AI Bridge** | Clean 4-category modular routing (**Free Fallback** `9Router` / `ZenGate`, **External CLIs** `agy` / `claude` / `codex` / `opencode`, **Custom API**, and **Offline Local AI** lazy `Ollama CLI`) with per-room independent **Module + Model** switching. |
| **Multi-Agent Group Pipelines** | Spin up reusable AI personas in a group chat, watch real-time execution states on the **Task Mindmap**, run independent steps in **DAG parallel waves** (`dependsOn`), pause or interrupt mid-flight, inject corrections, and resume cleanly without restarting from scratch. |
| **Token-Saving Memory & KV Cache** | Black-box **60k/90k U-curve rollover** + byte-frozen system prefix keeps cross-turn KV prefix cache warm (**87%–88.4% hit rate**, **-86% uncached input**, **67% faster follow-up turns**), paired with **0ms structured handoff batons**, **3-tier lazy tool schemas** (`chat` 3 / `work` 11 / `full` 17 tools, **-71% schema overhead in chat**), and full local SQLite history & Trash recovery. |
| **Smart Cross-Chat Awareness & `@Mention`** | **Zero everyday token waste**: a high-confidence topic guard stops casual chats from pulling in irrelevant room dumps, while an **on-demand recent-chats directory** (`get_hot_context` + `query_chat_dataset`) lets AI check neighboring windows only when needed. Type **`@partner`** or **`@group`** anytime to pull in live progress and lightweight summaries without copy-pasting. |
| **Clean Symmetric Reading & Draft Isolation** | Full-width symmetric AI prose, inline local image & artifact previews, smooth streaming waterfall rendering, persistent room renaming, and isolated per-room composer drafts. |
| **SOP.md Native Core** | Natively embeds **[SOP.md](https://github.com/hooosberg/SOP.md)** (`sop-md`) for sparse workflow activation, cross-session `trails.log` pitfall avoidance, and resumable `run.yaml` execution state. |
| **Local-First Privacy & Permission Gate** | Zero cloud account, zero tracking. Every high-risk file edit or shell command passes through an explicit local authorization gate before execution. |

<details>
<summary><strong>Recent Release & Optimization Highlights (v0.1.1 – v0.1.11)</strong></summary>

- **v0.1.11 — Clean 4-Category Model Taxonomy (Offline Ollama Separated from Fallback)**: Separated **Ollama** out of the automatic fallback pool and into a dedicated **Offline Local Models** category (`Free Fallback` `9Router`/`ZenGate` vs `External CLIs` vs `Custom API` vs `Offline AI`); removed Ollama from auto-fallback chains, pin-fallback candidates, and Auto-Bootstrap auto-installs so offline local models stay purely opt-in for air-gapped use.
- **v0.1.10 — Modular Per-Room Routing, Per-Room Auth, Sleep Guard, On-Demand iOS Simulator & Refresh Sync**: Added toggleable provider modules with per-room **Module + Model** routing and single-page **Models & Context** settings; added pre-enable CLI health checks, multi-hop auto-fallback, global minimum-1-active-AI rigid guard, and managed resident service cleanup; tightened first-install default to `readonly`, added a 3-tier composer permission switcher & per-room persistent `RoomAuthModal` (moving macOS permissions into **General**); added per-room top-right **Prevent Sleep** toggle (`caffeinate -i` with single-task auto-reset); integrated the external on-demand `ios-simulator` plugin (auto-shutdown on tab close); completed full 20-model `agy` list (incl. `xhigh`), eliminated window-resize first-frame flicker, and fixed refresh-reconnect reply sync via `recentlyFinishedRoomIds` + `no-store` headers.
- **v0.1.9 — 3-Tier Free Fallback Chain, Lazy Ollama CLI & Single-Button Auto-Bootstrap**: Added **9Router** as primary local free aggregator (`9Router → ZenGate → Ollama`), pure-CLI lazy start/stop for **Ollama** (zero idle power, retired `:cloud` auto-filtering, in-composer `ollama pull`), and single-button **Auto-Bootstrap** onboarding with live terminal logs.
- **v0.1.8 — Scheduler Card Layout & Overflow Polish**: Removed duplicate persona/room labels from scheduler cards, kept a single unified jump link on the bottom row in both collapsed and expanded states, fixed long-URL text wrapping inside prompt boxes (`[overflow-wrap:anywhere]`), and switched the expand/collapse trigger to crisp chevron arrows.

- **v0.1.7 — Dual-Mode Scheduler, Sound System, Full CJK Markdown & Video/Tab Polish**: Added a SQLite-persistent dual-mode `scheduler` plugin (`once`/`interval`/`cron` with 0-token `notify` vs `execute` modes and a minimalist auto-cleaning tab), CC0 1.0 notification sound preferences (`chatDone` & `scheduleTrigger`), full user-bubble Markdown + `remarkCjkBoldFallback` for CJK punctuation, lightweight native drag-and-drop local path forwarding, compact clickable inline image thumbnails, crisp custom `VideoPreviewPlayer` controls for narrow WKWebView panes, and Chrome-style bottom-flush right pane tabs aligned on a single horizontal centerline.
- **v0.1.6 — Runtime Core Fingerprinting & Seamless Auto-Restart**: Added `runtime` fingerprint telemetry to `/api/health` (`pid`, `startedAtMs`, `codeMtimeMs`, `activeTurnCount`) and automatic stale-core detection in the macOS shell (`ensureCoreAndLoad`), cleanly restarting outdated local server processes when idle without interrupting active turns.
- **v0.1.5 — Built-in Screenshot Skill, Smarter Auth Rules & Cleaner Tool Traces**: Bundled zero-PII `app-screenshot-studio` (with dynamic display-scale cursor tutorial support) backed by read-only skill sandbox whitelisting and a KV-cache-friendly ~40-token catalog index; fixed `rm -rf /*` & `rm -rf ~*` wildcard false positives so scoped temp cleanups succeed while catastrophic root/home wipes remain blocked; silenced benign file-probe misses in the execution timeline; and upgraded Markdown/Artifact inline HTML & relative image rendering.

- **v0.1.4 — On-Demand Cross-Chat Recall & Zero Everyday Overhead**: Added recency-sorted `recentChats` inside `get_hot_context` (0 extra tokens on normal turns), **`@group`** live progress & summary mentions, high-confidence topic guard (removing noisy CJK n-gram explosions and filler-word topic overwrites), and persistent room renaming.
- **v0.1.3 — Full-Width Prose, Inline Local Images & Draft Isolation**: Switched AI replies to balanced full-width reading layout, enabled inline local image/artifact previews in Markdown, and isolated composer drafts per room.
- **v0.1.2 — Universal Black-Box Token Optimization & DAG Squad Waves**: Unified 6-provider 60k/90k U-curve rollover, byte-frozen system prefix (87%–88.4% KV cache hit rate), 0ms structured handoff batons, 3-tier lazy tool schemas (-71% chat schema tokens), and parallel `dependsOn` group waves.
- **v0.1.1 — Streaming Waterfall & Markdown Performance**: Eliminated Markdown re-render jitter during fast token streaming and smoothed execution timeline updates.

</details>

---

## Visual Tour

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/showcase-avatars-sidebar.png" alt="Multi-Agent Crew & Pixel Avatars Sidebar" /><br />
      <sub><strong>1. Colorful Pixel-Art AI Crew</strong> — Build reusable partners & multi-agent group chats with DiceBear pixel avatars and clean contact separation.</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/welcome-light-en.png" alt="10-Second Zero-Friction AI Setup" /><br />
      <sub><strong>2. 10-Second Bring-Your-Own-AI Setup</strong> — Auto-detects local CLIs (<code>agy</code>, <code>claude</code>, <code>codex</code>, <code>opencode</code>) or falls back to Ollama / ZenGate.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/dmg-installer.png" alt="Tedcub macOS DMG Installer Window" /><br />
      <sub><strong>3. Clean macOS Installer</strong> — Silver installer disk volume clearly separated from <code>Tedcub.app</code>.</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/welcome-prompt-en.png" alt="Tailored AI Setup & Maintenance Prompts" /><br />
      <sub><strong>4. Zero-Button Maintenance</strong> — Copy one prompt for your external AI to switch models, install MCP tools, or upgrade.</sub>
    </td>
  </tr>
</table>

---

## 10-Second Quick Start (macOS)

1. **Prerequisite**: Have **Node.js 22+** (Homebrew, `nvm`, `volta`, `fnm`, `mise`, or `asdf`) and any AI tool you already use (`Antigravity`, `Claude Code`, `Codex`, `OpenCode`, `WorkBuddy`, `Cursor`, `Doubao`, `Qwen`, etc.).
2. **Install**: Download [**`Tedcub-macOS.dmg`**](https://github.com/hooosberg/tedcub/releases/latest), open the silver **Tedcub** installer disk, and drag **Tedcub** into **Applications**.
3. **Pair in 10 Seconds**: Launch Tedcub (supports one-click **EN / 中文** switching), select your existing AI tool, click **Copy Prompt**, and paste it into that AI tool. It automatically:
   - Bridges your signed-in local CLI (`agy` / `claude` / `codex` / `opencode`) with **zero extra API keys**, **or**
   - Connects your OpenAI-compatible API, **or**
   - Configures **ZenGate** or local **Ollama** (loopback endpoints need no API key) as a zero-cost working fallback.
   - Optionally sets up external MCP tools (`@playwright/mcp`, `sop-md`) cleanly outside Tedcub's source tree.
4. **Maintain via AI**: Switch models, install new MCP plugins, or check for updates anytime using the one-click maintenance prompts in **Settings → Models & Context**.

---

## How Tedcub Connects to SOP.md

```mermaid
flowchart LR
    U["You (Desktop Chat UI)"] <--> TC["Tedcub Desktop OS<br/>Personas · Group Pipelines · Task Mindmap"]
    TC <--> SK["SOP.md Protocol Core<br/>github.com/hooosberg/SOP.md<br/>activate · trails.log · run.yaml"]
    TC <--> PI["Pi Agent Core + Auth Gate<br/>Local SQLite · Segmented Batons · Permissions"]
    PI <--> AI["Your Existing AI Brain<br/>agy · claude · codex · opencode · API · Ollama · ZenGate"]
```

### Clean Core Trunk

```
packages/
├── sop-kernel/        # Local SQLite chat store, segmented memory rollover, contacts & trash, SOP.md kernel
├── harness-auth/      # Unified local tool authorization & approval gate
├── provider-plugins/  # 6-way provider registry (agy / claude / codex / opencode / OpenAI API / ZenGate)
├── harness-pi/        # Pi Agent Core runtime, external CLI streaming bridges, watchdog & process guard
├── server/            # Local Hono HTTP/SSE server + /api/mcp bridge + /api/setup/diagnostics
└── web-chat/          # React + Tailwind + Radix UI bilingual desktop interface & AI Setup Prompt
shells/
└── macos/             # Native Swift WKWebView thin shell, auto-updater & silver-disk DMG packager
skills/
└── app-screenshot-studio/ # Built-in zero-PII macOS app screenshot & cursor-tutorial skill
vendor/
└── sop-md/            # Vendored SOP.md core protocol (synced from hooosberg/SOP.md)
```

---

## Build From Source

Requires **Node.js 22+**.

```bash
npm install
npm run typecheck
npm run test:clis
npm run build:web

# Start local dev server + web UI
npm run dev

# Build standalone macOS app & branded silver-disk DMG installer
npm run build:macos:app
npm run package:macos:dmg
```

---

## Related Ecosystem & License

- **Core Protocol**: [**SOP.md**](https://github.com/hooosberg/SOP.md) — The plain-text workflow contract, bounded time-decaying routing (`trails.log`), and cross-session checkpoint specification powering Tedcub.
- **License**: Released under the [MIT License](./LICENSE).
- **Acknowledgments**: See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for the complete list of open-source libraries and licenses (Pi Agent Core, SOP.md, DiceBear Pixel Art, Hono, React, Radix UI, Tailwind CSS, Lucide, and more).
