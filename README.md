<p align="right"><strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a></p>

# Tedcub

**Bring-Your-Own-AI, SOP-native desktop chat OS** powered by [Pi Agent Core](https://github.com/badlogic/pi-mono) and [SOP.md](https://github.com/hooosberg/SOP.md).

Tedcub is intentionally **model-free and local-first**: your chats, segmented long-term memory, contacts, and group workflows stay 100% in local SQLite on your machine, while your existing AI tool acts as both the installer and brain.

---

## 10-Second Zero-Friction Setup (For Everyone)

1. **Prerequisite**: Have any AI tool on your computer (Antigravity `agy`, Claude Code `claude`, Codex `codex`, OpenCode `opencode`, WorkBuddy, Cursor, Doubao, Qwen, etc.).
2. **Launch Tedcub**: Open `Tedcub-macOS.dmg`, drag **Tedcub** into **Applications**, and launch it (or run from source).
3. **Paste One Prompt**: On the welcome screen (supports one-click **EN / 中文** switching), pick the AI tool you already use and click **Copy Prompt**. Paste it into your AI tool — it automatically:
   - Pairs directly with your local CLI (`agy` / `claude` / `codex` / `opencode`) with zero extra API keys, **or**
   - Connects your OpenAI-compatible API, **or**
   - Sets up **ZenGate** / local Ollama as a zero-cost working fallback when your host AI has no CLI port.
   - Optionally configures recommended external MCP tools (browser automation, desktop automation, `sop-md`) cleanly outside Tedcub's source tree.
4. **Maintain via AI**: Switch models, install new MCP tools, or upgrade later using the built-in maintenance prompts in **Settings → Models & Context**.

---

## Architecture (Clean Core Trunk)

```
packages/
├── sop-kernel/        # SQLite chat store, segmented memory rollover, contacts & trash, SOP.md kernel
├── harness-auth/      # Unified tool authorization & approval gate
├── provider-plugins/  # 6-way provider registry (agy / claude / codex / opencode / OpenAI API / ZenGate)
├── harness-pi/        # Pi Agent Core runtime, external CLI streaming bridges, watchdog & process guard
├── server/            # Local Hono HTTP/SSE server + /api/mcp bridge + /api/setup/diagnostics
└── web-chat/          # React + Tailwind + Radix UI bilingual desktop interface & AI Setup Prompt
shells/
└── macos/             # Native Swift WKWebView thin shell, auto-updater & styled DMG packager
vendor/
└── sop-md/            # Vendored SOP.md core protocol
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

# Build standalone macOS app & branded DMG installer
npm run build:macos:app
npm run package:macos:dmg
```

---

## License & Acknowledgments

Released under the [MIT License](./LICENSE).
See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for the complete list of open-source libraries and licenses (including Pi Agent Core, SOP.md, DiceBear Pixel Art, Hono, React, Radix UI, Tailwind CSS, and Lucide).
