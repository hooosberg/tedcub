<div align="center">
  <img src="./docs/assets/tedcub-icon.png" alt="Tedcub App Icon" width="112" height="112" />
  <h1>Tedcub</h1>
  <p><strong>Built-in Free Model Aggregators + Bring-Your-Own-AI, Local-First Desktop Chat OS — Flagship Reference App of <a href="https://github.com/hooosberg/SOP.md">SOP.md</a></strong></p>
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

> **Built on [SOP.md](https://github.com/hooosberg/SOP.md)** — While **[SOP.md](https://github.com/hooosberg/SOP.md)** defines the open plain-text workflow contract, bounded time-decaying routing memory (`trails.log`), and resumable execution checkpoints (`run.yaml`), **Tedcub** is its real-world desktop reference implementation: turning multi-agent SOP orchestration, built-in free model fallback routing, segmented memory, and per-room permission gates into an everyday chat workbench.

---

## Core Capabilities & Architecture

| Module / Capability | What Tedcub Delivers |
| :--- | :--- |
| **Built-in Free Model Aggregators & Auto-Failover** | Works out of the box even with **no paid AI subscription**. Integrates a 2-tier zero-cost online aggregator chain (**9Router → ZenGate**) with curated free models ranked by reasoning quality, automatic online failover, managed resident cleanup, and a rigid **minimum-1-active-AI** guard. |
| **4-Category Modular Per-Room AI Routing** | Cleanly splits models into **Free Fallback** (`9Router` / `ZenGate`), **External CLIs** (`Antigravity agy` 20-model lineup incl. `xhigh`, `Claude Code`, `Codex`, `OpenCode` with pre-enable health gates), **Custom API** (OpenAI-compatible), and **Offline Local AI** (lazy pure-CLI `Ollama` strictly separated from online fallback). Each room switches **Module + Model** independently and runs concurrently. |
| **1-Click Auto-Bootstrap & Single-Page Controls** | Launch with a single **"Auto-Configure & Launch"** button that scans installed local CLIs, wires the **9Router → ZenGate** free fallback chain with live terminal logs, and checks optional offline Ollama — managed cleanly in a single-page **Models & Context** panel. |
| **Multi-Agent Group Pipelines & Task Mindmap** | Spin up pixel-avatar AI teammates in a group chat, track real-time execution states on the **Task Mindmap**, run independent steps in **DAG parallel waves** (`dependsOn`), pause or steer mid-flight, and resume cleanly without restarting from scratch. |
| **Token-Saving Memory & Zero-Waste Cross-Chat** | **60k/90k U-curve rollover** + byte-frozen system prefix (**87%–88.4% KV cache hit rate**, **-86% uncached input**) + **0ms handoff batons** + **3-tier lazy tool schemas** (**-71% chat overhead**). A high-confidence topic guard prevents casual chat bloat while **on-demand cross-chat recall** and **`@partner` / `@group`** pull in neighboring progress instantly. |
| **Per-Room Security, Scheduler & Sleep Guard** | Tightened fresh-install baseline (**Read-Only** by default) with a 3-tier permission switcher right next to the composer; SQLite-persistent **dual-mode scheduler** (0-token `notify` vs auto-`execute` + CC0 chimes); per-room top-right **Prevent Sleep** toggle (`caffeinate -i` with auto-reset); plus on-demand plugins like **iOS Simulator** (zero idle process on tab close). |
| **SOP.md Native Core & Clean Reading** | Natively embeds **[SOP.md](https://github.com/hooosberg/SOP.md)** (`sop-md`), full-width symmetric prose, inline local image & narrow-pane video previews, built-in zero-PII `app-screenshot-studio` skill, and local SQLite history with Trash recovery. |

<details>
<summary><strong>Recent Milestone Highlights (v0.1.1 – v0.1.17)</strong></summary>

- **v0.1.17 — Target-Aware Loop Guard & Multi-Tab Browser Automation Resilience**: Refined `TurnProgressMonitor` to classify interactive browser/GUI actions (`computer`, `browser_batch`, `tab_activate`, GUI inputs) as forward progress, separated `javascript_eval` from passive waits with output-stagnation & target-repetition checks (eliminating false `polling_spin_loop` aborts during multi-tab workflows while still stopping genuine stagnant loops), preserved compact MCP target hints (`tabId`, `action`, `ref`, `selector`, `browser`) in `formatToolDetail` so cross-tab probing gets wider tolerance than same-target repeats, and silenced benign `read_file` `invalid line range` probe misses.

- **v0.1.16 — Structured Tool-Error Diagnostics & AgentLimb Compatibility Alignment**: Refactored `extractToolOutputPreview` (ACP) and `truncatePreview` (CLI) to recursively preserve structured JSON/array error payloads (`content[].text`, `error.message`, `_meta.error`, `rawOutput.isError`) without blank-red-badge truncation; added fallback summary lines for collapsed timelines; aligned static MCP guidance for numeric `ref` inputs and `tabs_context` pre-flight inspection (tested against AgentLimb `v0.9.1`).

- **v0.1.15 — Intent-Aware `[x]` Guardrail Auto-Continue, Loop Breaker, 3h+ `self_check` & `SOP.md v0.3.11`**: Replaced raw substring trail checks with action-intent boundaries (`SopKernel.guardToolCall`) and automatic same-session ACP skip-and-continue (`sopGuardBlocked`); added universal black-box `TurnProgressMonitor` (halts repeated identical errors & zero-progress polling spins, with active-progress grace extensions); raised `self_check` scheduling to 24–48 hops with 0-token local OS PID/log probing; silenced probe-miss noise & internal `output.txt` chips; vendored `SOP.md v0.3.11`.

- **v0.1.14 — Multi-Probe Channel Circuit Breaker, In-Flight Checkpoint Recovery & 6-Layer Architecture Inspector**: Replaced brittle timeout-only failover with an industry-standard staged connectivity probe & circuit-breaker engine (`healthy` / `flaky` / `cooling` / `unavailable`, multi-attempt backoff & half-open verification) plus one-click channel evaluation in Settings; added lightweight SQLite in-flight turn checkpoints (`inflight-recovery`) with instant zero-replay snapshot & thinking-waterfall restoration when switching rooms; refined execution-status classification (eliminating false error banners during connectivity probes/tool self-recovery); aligned the Plugins & Architecture Inspector with Tedcub's 6-layer topology; and unified `@` mention pinned/live-running sorting.

- **v0.1.13 — Adaptive PDF Preview, MCP Diagnostics, Rollover Guard & Loopback Hardening**: Added lazy-loaded `pdfjs-dist` adaptive fit-width PDF previewer for split & fullscreen panes; added multi-alias fault tolerance in `tedcub-memory` MCP (`tedcub_register_asset`, search/SOP tools), `file://` + line-anchor artifact resolution, and full `tool-errors.jsonl` diagnostics filtering; reinforced Turn-1 anti-thrash rollover watermark & suppressed bogus `/compact` hints; refined pinned-room collapse/sorting; and locked local server binding to `127.0.0.1` with localhost-only CORS and expanded secret-path filtering.

- **v0.1.12 — Low-Power Precompiled Core, Native Audio Bridge, About Updater & Smart Group `@` Orchestration**: Precompiled backend into `packages/server/dist/server.mjs` (eliminating resident `tsx` & `esbuild` idle processes, -47.7% core RAM, 0 idle timer wakeups), tightened `agy acp` idle pool (`75s` / `1` daemon + sleep trim), fixed `coreaudiod` sleep locks & WebView background throttling; added macOS native `NSSound` notification bridge + HTTP `206` Range audio streaming + WebAudio stall watchdog; redesigned **About** inline update check with bottom-left Settings badge dot; aligned group-creation member list with chat recency, streamlined lightweight manual groups, unified `@` multi-select (sticky 1-member vs one-shot multi-mention), and upgraded `@all` into 3-way AI-judged coordination (Direct Reply vs `tedcub-review` focused angles + lead report vs `tedcub-squad` Task Map).
- **v0.1.11 — Clean 4-Category Model Taxonomy**: Separated **Ollama CLI** into a dedicated **Offline Local Models** category so small air-gapped local models never hijack online **9Router → ZenGate** auto-fallback routing.
- **v0.1.10 — Modular Per-Room Routing, Per-Room Auth, Prevent Sleep & On-Demand iOS Simulator**: Added per-room **Module + Model** routing, single-page **Models & Context**, pre-enable CLI health checks, global minimum-1-AI rigid guard, default `readonly` + 3-tier composer permission switcher, per-room **Prevent Sleep** auto-reset (`caffeinate -i`), on-demand `ios-simulator` plugin, full 20-model `agy` list (incl. `xhigh`), and reliable refresh-reconnect reply sync.
- **v0.1.9 — Built-in Free Model Aggregator & 1-Click Auto-Bootstrap**: Integrated **9Router** as primary local free aggregator alongside **ZenGate**, pure-CLI lazy start/stop for **Ollama** (zero idle power, retired model filtering, in-composer `ollama pull`), and single-button **Auto-Bootstrap** onboarding.
- **v0.1.7 – v0.1.8 — Dual-Mode Scheduler, Sound System & Workbench Polish**: Added persistent **0-token Notify vs Execute** scheduler (`once`/`interval`/`cron`), CC0 meditation chimes, full CJK Markdown bolding, drag-and-drop local path forwarding, inline compact thumbnails, and custom narrow-pane video controls.
- **v0.1.5 – v0.1.6 — Auto-Restart Core Fingerprint & Built-in Screenshot Skill**: Added `/api/health` stale-core detection with idle auto-restart, zero-PII `app-screenshot-studio` skill, and scoped deletion safety rules.
- **v0.1.1 – v0.1.4 — Black-Box Token Engine, DAG Waves & On-Demand Cross-Chat**: Delivered 60k/90k U-curve rollover, byte-frozen KV cache prefixes (87%–88.4% hit rate), 3-tier lazy tool schemas (-71% chat tokens), DAG parallel squad waves, `@group` mentions, and full-width symmetric reading.

</details>

---

## Visual Tour

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/showcase-avatars-sidebar.png" alt="Multi-Agent Crew & Pixel Avatars Sidebar" /><br />
      <sub><strong>1. Colorful Pixel-Art AI Crew</strong> — Spin up reusable partners & multi-agent group chats with DiceBear pixel avatars and clean contact separation.</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/welcome-light-en.png" alt="1-Click Auto-Bootstrap & Free Model Aggregator Setup" /><br />
      <sub><strong>2. 1-Click Auto-Bootstrap & Built-in Free Models</strong> — Auto-scans local CLIs (<code>agy</code>, <code>claude</code>, <code>codex</code>, <code>opencode</code>) and wires <strong>9Router → ZenGate</strong> free models out of the box.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/assets/dmg-installer.png" alt="Tedcub macOS DMG Installer Window" /><br />
      <sub><strong>3. Clean macOS Installer</strong> — Silver installer disk volume clearly separated from <code>Tedcub.app</code>.</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/assets/welcome-prompt-en.png" alt="Single-Page Models & Maintenance Prompts" /><br />
      <sub><strong>4. Single-Page Modular Control & AI Maintenance</strong> — Toggle channels per category, switch models per room, or copy one prompt for external AI setup/upgrades.</sub>
    </td>
  </tr>
</table>

---

## 10-Second Quick Start (macOS)

1. **Prerequisite**: **Node.js 22+** (Homebrew, `nvm`, `volta`, `fnm`, `mise`, or `asdf`). Works immediately with built-in free model aggregators — or bring any AI CLI/API you already have (`Antigravity`, `Claude Code`, `Codex`, `OpenCode`, OpenAI-compatible API, or offline `Ollama CLI`).
2. **Install**: Download [**`Tedcub-macOS.dmg`**](https://github.com/hooosberg/tedcub/releases/latest), open the silver **Tedcub** installer disk, and drag **Tedcub** into **Applications**.
3. **1-Click Auto-Bootstrap**: Launch Tedcub (one-click **EN / 中文** switching) and click **Auto-Configure & Launch**. Tedcub automatically:
   - Detects signed-in local CLIs (`agy` / `claude` / `codex` / `opencode`) with **zero extra API keys**,
   - Wires the 2-tier free online aggregator fallback (**9Router → ZenGate**) so you can start chatting free right away,
   - Optionally detects local **Ollama CLI** for pure offline/air-gapped rooms without polluting online fallback.
4. **Per-Room Switching & Maintenance**: Switch **Module + Model** and **Read-Only / Ask / Auto** permission tier directly beside the chat composer anytime, or open single-page **Settings → Models & Context** to toggle modules, add custom APIs, or copy one-click AI maintenance prompts.

---

## How Tedcub Connects to SOP.md

```mermaid
flowchart LR
    U["You (Desktop Chat UI)"] <--> TC["Tedcub Desktop OS<br/>Per-Room Routing · Pixel Group Pipelines · Task Mindmap"]
    TC <--> SK["SOP.md Protocol Core<br/>github.com/hooosberg/SOP.md<br/>activate · trails.log · run.yaml"]
    TC <--> PI["Pi Agent Core + Auth Gate<br/>Local SQLite · Segmented Batons · Per-Room Permissions"]
    PI <--> AI["4-Category AI Engine<br/>9Router · ZenGate · agy/claude/codex/opencode · API · Ollama (Offline)"]
```

---

## Engineering Deep Dive: Context U-Curve & KV Cache Optimization

Running long-horizon agent tasks (hundreds of tool calls) creates a sharp tension between cost, latency, and prefix KV Cache reuse. Based on **3,241 real execution steps** across five multi-step workflows (mean growth `g = 2,139 tokens/step`, cold-start base `21,651` tokens), we measured a clear **U-shaped cost curve**:

<p align="center">
  <img src="./docs/assets/context-kv-u-curve.png" alt="Tedcub U-Curve Context Cost and Cross-Turn KV Cache Benchmark" width="940" />
</p>

1. **Left wall (rolling over too early)**: Resetting sessions every turn or at low thresholds (`<35k`) forces a full uncached cold-start prompt every turn and drops cross-turn KV Cache reuse to `0%`.
2. **Right wall (never segmenting)**: Leaving an agent in one growing session pushes the context window to `161k–225k` on average (`277k–364k` peak) on a 550-tool-call workload. In our audit, **32%–60%** of steps crossed the `>=200k` 2x long-context pricing tier, pushing total throughput to **46.77M–57.63M** tokens.
3. **Sweet spot (`50k–90k`, default `60k soft / 90k hard`)**: Equivalent cost bottoms out between `50k` and `90k` tokens while keeping `>=200k` cliff hits at **0%**. Even before fixing KV Cache reuse, staying inside this band cut total throughput on a 550-tool-call workload to **24.54M tokens (-48% to -57%)**.

### Two Hidden Traps That Kill KV Cache in Multi-CLI Agents

When orchestrating heterogeneous external CLIs (`agy`, `claude`, `codex`, `opencode`) alongside direct APIs, two implementation details silently collapse cross-turn KV Cache hit rates to `0%`:

- **Cumulative turn traffic mistaken for active window size**: External agent CLIs report `inputTokens` summed across all internal tool calls within a turn (e.g. 39 tool calls reported as `171k` cumulative tokens when the actual window only holds `~61.5k`). Comparing cumulative traffic directly against a context limit triggered **98.5% (65/66)** false Turn-1 rollovers in historical replay.
- **Dynamic state placed at Position 0**: Prefix KV Cache requires byte-for-byte identity from the start of the prompt. Putting per-turn step progress, decisions, unbounded `room.assets` lists (which grew up to 121 paths / 14k tokens), or Turn-1 persona headers inside `systemPrompt` invalidated the entire prefix on every turn.

### How Tedcub Solves Both Without Breaking Black-Box CLIs

Without modifying any external CLI's private local config files, Tedcub keeps changes inside its generic kernel (`sop-kernel`, `provider-plugins`, `harness-pi`):

- **Dual-track watermark normalizer (`usageSemantics`)**: Direct APIs report `per-step` occupancy; black-box CLIs declare `turn-cumulative` and normalize by `toolCount + 1`, paired with `60k / 90k` rollover thresholds and a Turn-1 anti-thrash guard up to a `120k` emergency ceiling.
- **Byte-frozen prefix + dynamic tail injection**: `systemPrompt` stays 100% byte-identical for the lifetime of a segment. Per-turn state, 12-item LRU-capped assets (filtering temp/frame noise), and dynamic SOP activations move into `dynamicTurnContext`, prepended only to the latest user message.
- **Zero-blocking `<5ms` structured baton + lazy tool profiles**: At rollover, Tedcub extracts modified paths, decisions, and hard constraints deterministically in `1–5ms` (replacing `2.4–5.3s` blocking LLM summaries), while optional LLM polish runs asynchronously. Self-managed channels load `chat` (3 tools), `work` (11 tools), or `full` (17 tools), cutting casual-chat tool schema overhead by **71.1%**.

| Benchmark (Anonymized Aggregate) | Baseline (Before / Unsegmented) | Tedcub Optimized | Measured Delta |
| :--- | :--- | :--- | :--- |
| **550-Tool-Call Throughput** | `46.77M–57.63M` tokens (`32%–60%` >=200k) | `24.54M` tokens (`0%` >=200k) | **-48% to -57%** throughput |
| **66-Turn Historical Replay** | `98.5%` (65/66) false Turn-1 rollover | `3.0%` (2/66) rollover, `63.6%` reuse | **~1.092M** cold tokens saved |
| **Live ACP Turn 2 / Turn 3 KV Hit** | `0.0%` (`31,416` uncached input) | **`87.0%` / `88.4%`** (`2,941` / `2,679` uncached) | **-86.4% to -87.6%** uncached input |
| **Live Steady-State Latency & Handoff** | `8.30s` cold E2E / `2,436–5,280ms` post-turn | **`2.77s`** warm E2E / **`1–3ms`** handoff | **-67%** latency, **>99.8%** faster handoff |

### Clean Core Trunk

```
packages/
├── sop-kernel/        # Local SQLite chat store, 60k/90k rollover, scheduler, search & SOP.md kernel
├── harness-auth/      # Per-room & global local tool authorization gate (readonly default)
├── provider-plugins/  # 4-category modular registry (9Router / ZenGate / CLIs / API / Offline Ollama)
├── harness-pi/        # Pi Agent Core runtime, Auto-Bootstrap, fallback router, lazy services & plugins
├── server/            # Local Hono HTTP/SSE server, scheduler runner, SleepGuard & /api/mcp bridge
└── web-chat/          # React + Tailwind + Radix UI bilingual desktop UI, Task Mindmap & plugin host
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
