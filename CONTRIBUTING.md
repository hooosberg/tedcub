# Contributing to Tedcub

Thanks for helping improve Tedcub. We keep the desktop app minimal and cross-platform (**macOS & Windows**), while letting domain workflows grow freely outside the core.

## Core Boundary: Minimal Core × Open Ecosystem

- **In core (PRs & Issues welcome)**: Stability fixes, macOS / Windows shell parity, CLI & model adapters (`Claude Code`, `Codex`, `OpenCode`, `Antigravity`, `Ollama`, OpenAI-compatible APIs), `SOP.md` memory/context primitives, security firewall hardening, and bilingual UI polish.
- **Outside core (post in Discussions instead)**: Vertical industry templates (investing, e-commerce, legal, content ops, etc.) and custom `SOP.md` playbooks. Share those in [**GitHub Discussions → Show & Tell**](https://github.com/hooosberg/tedcub/discussions/categories/show-tell-sop-workflows) so everyone can reuse them without bloating the app.

## Ways to Contribute

1. **Report a Bug (macOS or Windows)**: Open a [Bug Report](https://github.com/hooosberg/tedcub/issues/new?template=bug_report.yml) with your OS, Tedcub version, AI channel, permission tier, and minimal steps to reproduce.
2. **Share an SOP Workflow**: Post your plain-text `SOP.md` recipe or multi-partner setup in [Show & Tell](https://github.com/hooosberg/tedcub/discussions/categories/show-tell-sop-workflows).
3. **Propose a Core Primitive or Adapter**: Discuss plugin/MCP ideas in [Plugins & Adapters](https://github.com/hooosberg/tedcub/discussions/categories/plugins-adapters) or open a [Feature Request](https://github.com/hooosberg/tedcub/issues/new?template=feature_request.yml).
4. **Submit a Pull Request**: Fork the repo, keep changes focused, and run the local checks below before opening a PR.

## Local Development & Pre-PR Checks

Requires **Node.js 22+**.

```bash
npm install
npm run typecheck
npm run test:clis
npm run test:security-redteam
npm run build:web
```

### Hygiene Rules

- **Zero PII / Zero Secrets**: Never commit API keys, `.env` files, local SQLite databases (`*.db`), or personal absolute paths.
- **Platform Isolation**: Keep OS-specific packaging/runtime branches inside `packages/harness-pi/src/platform/*` or `shells/{macos,windows}/`, not scattered across core orchestration.
- **Security Red Lines**: Any change touching command execution, file deletion, or CLI permission propagation must keep `npm run test:security-redteam` passing.

## License

By submitting a pull request, you agree that your contribution is licensed under the repository's [MIT License](./LICENSE).
