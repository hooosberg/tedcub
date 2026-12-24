# Security Policy

## Supported Versions

Security fixes are shipped on the latest `v0.1.x` release for both macOS (`.dmg`) and Windows (`.zip`).

| Version | Supported |
| :--- | :--- |
| Latest `v0.1.x` | Yes |
| Older `v0.1.x` builds | Please upgrade to the latest release |

## Reporting a Vulnerability

Because Tedcub can run local terminal commands, access workspace files, and bridge external CLIs/MCP tools, we treat security issues as top priority.

**Please do not open a public GitHub Issue for undisclosed security vulnerabilities.**

Instead, report privately via either channel:

1. **GitHub Security Advisories** (preferred): Go to the repository's **Security → Advisories → Report a vulnerability**.
2. **Email**: Send details to [`zikedece@proton.me`](mailto:zikedece@proton.me) with subject `[Tedcub Security] <short summary>`.

Please include:
- Affected OS (macOS / Windows) and Tedcub version
- Room permission tier (`Read-Only`, `Ask`, or `Full-Auto`) and AI channel
- Minimal reproduction command/payload and expected vs actual behavior

We aim to acknowledge reports within **48 hours** and ship critical security patches outside the regular weekly release cadence as soon as verified.

## Security Architecture Highlights

- **Read-Only by Default**: Fresh installs and new rooms start in `Read-Only` mode; elevated permissions are scoped per room.
- **215-Vector Cross-Platform Command Firewall**: Destructive commands, shell obfuscation, and sensitive credential paths (`.env`, SSH keys, Keychains) are blocked or hard-gated across macOS and Windows even under `Full-Auto`, continuously locked by `npm run test:security-redteam`.
- **Zero-PII Public Export**: Every public export runs automated sanitization and secret/path auditing before reaching GitHub.
