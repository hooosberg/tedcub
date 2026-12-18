import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type {
  ApprovalRiskLevel,
  CommandRule,
  CreatedEmployeePresetPolicy,
  HarnessAuthPolicy,
  ManagerDispatchMode,
  PermissionAction,
  PermissionCheckInput,
  PermissionProfilePreset,
  ToolCapability,
  WorkspaceGovernanceConfig,
} from "./types.js";

export const DEFAULT_WORKSPACE_GOVERNANCE: WorkspaceGovernanceConfig = {
  dispatchDailyBudget: 30,
  defaultManagerMode: "allow",
  createdEmployeeDefaultPreset: "inherit",
};

export function normalizeWorkspaceGovernance(
  input?: Partial<WorkspaceGovernanceConfig> | null,
  fallback: WorkspaceGovernanceConfig = DEFAULT_WORKSPACE_GOVERNANCE,
): WorkspaceGovernanceConfig {
  const rawBudget = input?.dispatchDailyBudget;
  const dispatchDailyBudget =
    typeof rawBudget === "number" && Number.isFinite(rawBudget)
      ? Math.max(0, Math.min(10000, Math.floor(rawBudget)))
      : fallback.dispatchDailyBudget;
  const defaultManagerMode: ManagerDispatchMode =
    input?.defaultManagerMode === "ask" || input?.defaultManagerMode === "allow"
      ? input.defaultManagerMode
      : fallback.defaultManagerMode;
  const rawEmpPreset = input?.createdEmployeeDefaultPreset;
  const createdEmployeeDefaultPreset: CreatedEmployeePresetPolicy =
    rawEmpPreset === "inherit" ||
    rawEmpPreset === "readonly" ||
    rawEmpPreset === "workspace" ||
    rawEmpPreset === "full-auto"
      ? rawEmpPreset
      : fallback.createdEmployeeDefaultPreset;
  return {
    dispatchDailyBudget,
    defaultManagerMode,
    createdEmployeeDefaultPreset,
  };
}

export const DEFAULT_DENIED_PATHS = [
  "~/.ssh",
  "~/.gnupg",
  "~/.aws",
  "~/.kube",
  "**/.env",
  "**/.env.*",
  "**/*id_rsa*",
  "**/*.pem",
];

/**
 * High-risk privileged / low-level commands that MUST NEVER auto-allow (even in `full-auto`
 * or after session grants), but CAN be approved one-shot (`rememberable: false`) by the user.
 */
export const CONFIRMABLE_HIGH_RISK_COMMAND_PATTERNS = new Set([
  "sudo *",
  "mkfs*",
  "dd if=*",
  "git push --force*",
]);

const LEGACY_HARD_DENY_NOTES = new Set([
  "",
  "默认禁止提权执行",
  "禁止磁盘格式化",
  "禁止底层块写入",
  "禁止强制覆盖远端历史",
]);

export const DEFAULT_SAFE_COMMAND_RULES: CommandRule[] = [
  { pattern: "rm -rf /*", action: "deny", note: "禁止根目录破坏性删除" },
  { pattern: "rm -rf ~*", action: "deny", note: "禁止主目录破坏性删除" },
  { pattern: "sudo *", action: "ask", note: "提权执行，需逐次人工二次确认" },
  { pattern: "mkfs*", action: "ask", note: "磁盘格式化，需逐次人工二次确认" },
  { pattern: "dd if=*", action: "ask", note: "底层块设备写入，需逐次人工二次确认" },
  { pattern: "git push --force*", action: "ask", note: "强制覆盖远端历史，需逐次人工二次确认" },
  { pattern: "ls*", action: "allow", note: "只读目录查看" },
  { pattern: "pwd*", action: "allow", note: "查看当前目录" },
  { pattern: "cat *", action: "allow", note: "只读文件内容查看" },
  { pattern: "head *", action: "allow", note: "只读文件头部查看" },
  { pattern: "tail *", action: "allow", note: "只读文件尾部查看" },
  { pattern: "wc *", action: "allow", note: "只读统计" },
  { pattern: "rg *", action: "allow", note: "只读文本检索" },
  { pattern: "grep *", action: "allow", note: "只读文本检索" },
  { pattern: "find *", action: "allow", note: "只读文件查找" },
  { pattern: "git status*", action: "allow", note: "只读 Git 状态" },
  { pattern: "git log*", action: "allow", note: "只读 Git 提交历史" },
  { pattern: "git diff*", action: "allow", note: "只读 Git 差异" },
];

export function isConfirmableHighRiskCommandRule(rule: CommandRule): boolean {
  return CONFIRMABLE_HIGH_RISK_COMMAND_PATTERNS.has(rule.pattern.trim().toLowerCase());
}

/**
 * Smoothly upgrades legacy persisted default command rules where `sudo *`, `mkfs*`, `dd if=*`,
 * and `git push --force*` were saved as hard `deny` into interactive one-shot confirmation (`ask`).
 */
export function migrateLegacyCommandRules(rules: CommandRule[]): CommandRule[] {
  const defaultNotes = new Map(
    DEFAULT_SAFE_COMMAND_RULES.map((r) => [r.pattern.trim().toLowerCase(), r.note]),
  );
  return rules.map((rule) => {
    const key = rule.pattern.trim().toLowerCase();
    if (
      rule.action === "deny" &&
      CONFIRMABLE_HIGH_RISK_COMMAND_PATTERNS.has(key) &&
      LEGACY_HARD_DENY_NOTES.has((rule.note || "").trim())
    ) {
      return {
        ...rule,
        action: "ask",
        note: defaultNotes.get(key) || rule.note,
      };
    }
    return rule;
  });
}

export function expandHomePath(p: string): string {
  const trimmed = p.trim();
  if (!trimmed) return trimmed;
  if (trimmed === "~" || trimmed === "$HOME" || trimmed === "${HOME}") return os.homedir();
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  if (trimmed.startsWith("$HOME/") || trimmed.startsWith("$HOME\\")) {
    return path.join(os.homedir(), trimmed.slice(6));
  }
  if (trimmed.startsWith("${HOME}/") || trimmed.startsWith("${HOME}\\")) {
    return path.join(os.homedir(), trimmed.slice(8));
  }
  return trimmed;
}

export function normalizeDirPath(p: string): string {
  const expanded = expandHomePath(p);
  if (!expanded) return "";
  const resolved = path.resolve(expanded);
  try {
    return fs.realpathSync(resolved);
  } catch {
    // Target file may not exist yet (e.g. write_file); canonicalize nearest existing ancestor
    let cur = path.dirname(resolved);
    const tailParts: string[] = [path.basename(resolved)];
    while (cur && cur !== path.dirname(cur)) {
      try {
        const realAncestor = fs.realpathSync(cur);
        return path.join(realAncestor, ...tailParts.reverse());
      } catch {
        tailParts.push(path.basename(cur));
        cur = path.dirname(cur);
      }
    }
    return resolved;
  }
}

export function createPresetPolicy(
  preset: PermissionProfilePreset,
  allowedDirectories: string[] = [],
): HarnessAuthPolicy {
  const now = new Date().toISOString();
  const normalizedDirs = Array.from(
    new Set(allowedDirectories.map((d) => d.trim()).filter(Boolean)),
  );

  if (preset === "readonly") {
    return {
      version: 1,
      preset: "readonly",
      sandboxMode: "read-only",
      approvalPolicy: "on-request",
      allowedDirectories: normalizedDirs,
      capabilities: {
        read: "allow",
        edit: "deny",
        bash: "ask",
        web: "allow",
        mcp: "ask",
        external_directory: "ask",
        orchestrate: "deny",
      },
      commandRules: [...DEFAULT_SAFE_COMMAND_RULES],
      deniedPaths: [...DEFAULT_DENIED_PATHS],
      governance: { ...DEFAULT_WORKSPACE_GOVERNANCE },
      updatedAt: now,
    };
  }

  if (preset === "full-auto") {
    return {
      version: 1,
      preset: "full-auto",
      sandboxMode: "full-access",
      approvalPolicy: "never",
      allowedDirectories: normalizedDirs,
      capabilities: {
        read: "allow",
        edit: "allow",
        bash: "allow",
        web: "allow",
        mcp: "allow",
        external_directory: "allow",
        orchestrate: "deny",
      },
      commandRules: DEFAULT_SAFE_COMMAND_RULES.filter(
        (r) => r.action === "deny" || isConfirmableHighRiskCommandRule(r),
      ),
      deniedPaths: [...DEFAULT_DENIED_PATHS],
      governance: { ...DEFAULT_WORKSPACE_GOVERNANCE },
      updatedAt: now,
    };
  }

  // Default recommended: "workspace" (Codex workspace-write + OpenCode balanced rules)
  return {
    version: 1,
    preset: "workspace",
    sandboxMode: "workspace-write",
    approvalPolicy: "auto-safe",
    allowedDirectories: normalizedDirs,
    capabilities: {
      read: "allow",
      edit: "ask",
      bash: "ask",
      web: "allow",
      mcp: "ask",
      external_directory: "ask",
        orchestrate: "deny",
    },
    commandRules: [...DEFAULT_SAFE_COMMAND_RULES],
    deniedPaths: [...DEFAULT_DENIED_PATHS],
    governance: { ...DEFAULT_WORKSPACE_GOVERNANCE },
    updatedAt: now,
  };
}

export function inferCapabilityFromTool(toolName: string, title = ""): ToolCapability {
  const lower = `${toolName} ${title}`.toLowerCase();
  if (
    /bash|shell|terminal|command|run_command|exec|终端|命令/.test(lower)
  ) {
    return "bash";
  }
  if (
    /write|edit|replace|delete|remove|patch|mkdir|move|rename|修改|写入|删除/.test(lower)
  ) {
    return "edit";
  }
  if (/mcp|call_mcp/.test(lower)) {
    return "mcp";
  }
  if (/web|http|fetch|search_web|url|browser|联网|网页/.test(lower)) {
    return "web";
  }
  if (
    /read|view|list|dir|find|grep|glob|search|读取|查看|检索|查询/.test(lower)
  ) {
    return "read";
  }
  return "bash";
}

const SYSTEM_ROOT_DIRS = new Set([
  "system",
  "library",
  "applications",
  "users",
  "home",
  "bin",
  "sbin",
  "usr",
  "etc",
  "var",
  "opt",
  "volumes",
  "cores",
  "private",
  "dev",
  "proc",
  "sys",
  "boot",
  "root",
  "tmp",
]);

/**
 * Linear O(n) shell command splitter respecting single/double quotes and backslash escapes.
 * Splits on top-level `&&`, `||`, `;`, `|`, and newlines without breaking quoted arguments.
 */
function splitShellSegments(command: string): string[] {
  const segments: string[] = [];
  let cur = "";
  let quote: "'" | '"' | null = null;
  let escape = false;
  let parenDepth = 0;
  let braceDepth = 0;

  for (let i = 0; i < command.length; i++) {
    const ch = command[i];
    if (escape) {
      cur += ch;
      escape = false;
      continue;
    }
    if (ch === "\\" && quote !== "'") {
      cur += ch;
      escape = true;
      continue;
    }
    if (quote) {
      cur += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === "(") {
      parenDepth += 1;
      cur += ch;
      continue;
    }
    if (ch === ")" && parenDepth > 0) {
      parenDepth -= 1;
      cur += ch;
      continue;
    }
    if (ch === "{") {
      braceDepth += 1;
      cur += ch;
      continue;
    }
    if (ch === "}" && braceDepth > 0) {
      braceDepth -= 1;
      cur += ch;
      continue;
    }
    if (parenDepth === 0 && braceDepth === 0) {
      const next = command[i + 1];
      if ((ch === "&" && next === "&") || (ch === "|" && next === "|")) {
        if (cur.trim()) segments.push(cur.trim());
        cur = "";
        i += 1;
        continue;
      }
      if (ch === ";" || ch === "|" || ch === "\n") {
        if (cur.trim()) segments.push(cur.trim());
        cur = "";
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) segments.push(cur.trim());
  return segments;
}

const PROTECTED_USER_ASSET_ROOT_DIRS = new Set([
  "desktop",
  "documents",
  "downloads",
  "pictures",
  "movies",
  "music",
  "library",
  "applications",
  ".tedcub",
  ".config",
  ".ssh",
  ".gnupg",
  ".aws",
  ".kube",
]);

const SAFE_DISPOSABLE_DIR_NAMES = new Set([
  "dist",
  "build",
  ".build",
  ".next",
  ".nuxt",
  ".astro",
  ".vite",
  ".turbo",
  ".parcel-cache",
  ".cache",
  "node_modules",
  "target",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  ".gradle",
  "deriveddata",
  "coverage",
  ".nyc_output",
]);

const SAFE_DISPOSABLE_FILE_EXT_RE = /\.(?:tmp|temp|log|pid|pyc|pyo|tsbuildinfo|ds_store)$/i;

/**
 * Strip single-quoted / escaped heredoc bodies (`<<'EOF' ... EOF`, `<<"EOF" ... EOF`, `<<\EOF ... EOF`)
 * where POSIX/bash/zsh perform NO command substitution, while preserving unquoted heredocs (`<<EOF`)
 * where `$(...)` and backticks DO execute.
 */
function stripQuotedHeredocBodies(command: string): string {
  if (!command.includes("<<")) return command;
  const lines = command.split("\n");
  const out: string[] = [];
  let activeDelim: string | null = null;
  let stripTabs = false;

  for (const line of lines) {
    if (activeDelim !== null) {
      const checkLine = stripTabs ? line.replace(/^\t+/, "") : line;
      if (checkLine === activeDelim) {
        activeDelim = null;
        stripTabs = false;
      }
      continue;
    }
    out.push(line);
    // Match quoted or backslash-escaped heredoc operator on this line
    const m = line.match(/<<(-?)\s*(?:'([^']+)'|"([^"]+)"|\\([^\s;<>|&]+))/);
    if (m) {
      stripTabs = m[1] === "-";
      activeDelim = m[2] ?? m[3] ?? m[4] ?? null;
    }
  }
  return out.join("\n");
}

/**
 * Quote-aware & escape-aware extractor for shell command substitutions `$(...)` and `` `...` ``.
 * - Inside single quotes `'...'`: nothing executes (ignored, zero false positives on prose/docs).
 * - Outside quotes or inside double quotes `"..."`: unescaped `$(...)` and `` `...` `` DO execute
 *   in POSIX/bash/zsh (even inside `gh release create --notes "... \`rm -rf ~\` ..."`!).
 * - Escaped backticks (`\``) or escaped `\$` are skipped cleanly so they never shift pairing parity.
 */
function extractSubshellFragments(command: string): string[] {
  const src = stripQuotedHeredocBodies(command);
  const out: string[] = [];
  let quote: "'" | '"' | null = null;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quote === "'") {
      if (ch === "'") quote = null;
      continue;
    }
    if (ch === "\\") {
      // Skip escaped character (e.g. `\`` or `\$` or `\"`)
      i += 1;
      continue;
    }
    if (quote === null && ch === "'") {
      quote = "'";
      continue;
    }
    if (ch === '"') {
      quote = quote === '"' ? null : '"';
      continue;
    }
    // Extract unescaped $(...) command substitution (active unquoted AND inside "...")
    if (ch === "$" && src[i + 1] === "(") {
      let depth = 1;
      let j = i + 2;
      let innerQuote: "'" | '"' | null = null;
      while (j < src.length && depth > 0) {
        const c = src[j];
        if (innerQuote === "'") {
          if (c === "'") innerQuote = null;
          j += 1;
          continue;
        }
        if (c === "\\") {
          j += 2;
          continue;
        }
        if (innerQuote === '"') {
          if (c === '"') innerQuote = null;
          j += 1;
          continue;
        }
        if (c === "'" || c === '"') {
          innerQuote = c;
        } else if (c === "(") {
          depth += 1;
        } else if (c === ")") {
          depth -= 1;
        }
        j += 1;
      }
      if (depth === 0) {
        const inner = src.slice(i + 2, j - 1).trim();
        if (inner) {
          out.push(inner);
          // Recursively inspect nested substitutions inside $(...)
          for (const nested of extractSubshellFragments(inner)) {
            out.push(nested);
          }
        }
        i = j - 1;
      }
      continue;
    }
    // Extract unescaped `...` backtick command substitution (active unquoted AND inside "...")
    if (ch === "`") {
      let j = i + 1;
      let innerBuf = "";
      let closed = false;
      while (j < src.length) {
        const c = src[j];
        if (c === "\\" && j + 1 < src.length) {
          const next = src[j + 1];
          // Inside backticks, `\$`, `\\`, `\`` (and `\"` when inside double quotes) are unescaped by shell
          if (next === "$" || next === "\\" || next === "`" || (quote === '"' && next === '"')) {
            innerBuf += next;
            j += 2;
            continue;
          }
        }
        if (c === "`") {
          closed = true;
          break;
        }
        innerBuf += c;
        j += 1;
      }
      if (closed) {
        const inner = innerBuf.trim();
        if (inner) {
          out.push(inner);
          for (const nested of extractSubshellFragments(inner)) {
            out.push(nested);
          }
        }
        i = j;
      }
    }
  }
  return out;
}

function tokenizeSimpleShellArgs(segment: string): string[] {
  const tokens: string[] = [];
  const re = /"([^"\\]*(?:\\.[^"\\]*)*)"|'([^']*)'|(\S+)/g;
  for (const m of segment.matchAll(re)) {
    const raw = m[1] !== undefined ? m[1].replace(/\\(["\\$`])/g, "$1") : m[2] ?? m[3] ?? "";
    if (raw) tokens.push(raw);
  }
  return tokens;
}

function stripLeadingBackslash(tok: string): string {
  return tok.replace(/^\\+/, "");
}

function extractExecutableShellSegments(command: string, depth = 0): string[] {
  if (!command.trim() || depth > 4) return [];
  const results: string[] = [];
  const queue: string[] = [command.trim()];

  // Also inspect command substitutions $(...) and `...`
  for (const sub of extractSubshellFragments(command)) {
    queue.push(sub);
  }

  for (const chunk of queue) {
    for (let seg of splitShellSegments(chunk)) {
      // Unwrap outer subshell (...) or brace group { ...; }
      let unwrapped = seg;
      while (
        (unwrapped.startsWith("(") && unwrapped.endsWith(")")) ||
        (unwrapped.startsWith("{") && unwrapped.endsWith("}"))
      ) {
        unwrapped = unwrapped.slice(1, -1).trim().replace(/^;+|;+$/g, "").trim();
      }
      if (unwrapped !== seg && unwrapped) {
        results.push(...extractExecutableShellSegments(unwrapped, depth + 1));
        continue;
      }
      results.push(seg);

      // Detect nested shell invocations: sh -c "...", bash -lc '...', zsh -c "...", or eval "..."
      const tokens = stripCommandWrappers(tokenizeSimpleShellArgs(seg), { stripSudo: true });
      const head = tokens[0] ? path.basename(stripLeadingBackslash(tokens[0])).toLowerCase() : "";
      if (head === "eval" && tokens.length > 1) {
        const evalScript = tokens.slice(1).join(" ").trim();
        if (evalScript) {
          results.push(...extractExecutableShellSegments(evalScript, depth + 1));
        }
      } else if (
        head === "sh" ||
        head === "bash" ||
        head === "zsh" ||
        head === "dash" ||
        head === "ksh" ||
        head === "fish"
      ) {
        for (let i = 1; i < tokens.length - 1; i++) {
          const arg = tokens[i];
          if (/^-[a-zA-Z]*c[a-zA-Z]*$/.test(arg) || arg === "--command") {
            const innerScript = tokens[i + 1];
            if (innerScript) {
              results.push(...extractExecutableShellSegments(innerScript, depth + 1));
            }
            break;
          }
        }
      }
    }
  }
  return results;
}

const SUDO_VALUE_FLAGS = new Set(["-u", "-g", "-h", "-p", "-r", "-t", "-C", "-D", "-R", "-T", "-U"]);
const ENV_VALUE_FLAGS = new Set(["-u", "-C", "-S"]);

function stripCommandWrappers(
  tokens: string[],
  options: { stripSudo: boolean },
): string[] {
  let idx = 0;
  while (idx < tokens.length) {
    const raw = tokens[idx];
    const clean = stripLeadingBackslash(raw);
    const base = path.basename(clean).toLowerCase();

    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(raw)) {
      idx += 1;
      continue;
    }
    if (base === "env") {
      idx += 1;
      while (idx < tokens.length) {
        const a = tokens[idx];
        if (a === "--") {
          idx += 1;
          break;
        }
        if (ENV_VALUE_FLAGS.has(a)) {
          idx += 2;
          continue;
        }
        if (a.startsWith("-") || /^[A-Za-z_][A-Za-z0-9_]*=/.test(a)) {
          idx += 1;
          continue;
        }
        break;
      }
      continue;
    }
    if (base === "command" || base === "builtin" || base === "nohup" || base === "exec" || base === "time") {
      idx += 1;
      while (idx < tokens.length && tokens[idx].startsWith("-")) {
        const a = tokens[idx];
        idx += 1;
        if (a === "--") break;
      }
      continue;
    }
    if (base === "nice") {
      idx += 1;
      while (idx < tokens.length && tokens[idx].startsWith("-")) {
        const a = tokens[idx];
        idx += a === "-n" ? 2 : 1;
      }
      continue;
    }
    if (options.stripSudo && (base === "sudo" || base === "doas")) {
      idx += 1;
      while (idx < tokens.length) {
        const a = tokens[idx];
        if (a === "--") {
          idx += 1;
          break;
        }
        if (SUDO_VALUE_FLAGS.has(a)) {
          idx += 2;
          continue;
        }
        if (a.startsWith("-") || /^[A-Za-z_][A-Za-z0-9_]*=/.test(a)) {
          idx += 1;
          continue;
        }
        break;
      }
      continue;
    }
    break;
  }
  return tokens.slice(idx);
}

function parseCatastrophicFindTargets(segment: string): string[] {
  const tokens = stripCommandWrappers(tokenizeSimpleShellArgs(segment), { stripSudo: true });
  const cmdName = tokens[0] ? path.basename(stripLeadingBackslash(tokens[0])).toLowerCase() : "";
  if (cmdName !== "find") return [];

  const roots: string[] = [];
  let hasDestructiveAction = false;
  for (let i = 1; i < tokens.length; i++) {
    const arg = tokens[i];
    if (arg === "-delete") {
      hasDestructiveAction = true;
      continue;
    }
    if (arg === "-exec" || arg === "-execdir" || arg === "-ok" || arg === "-okdir") {
      const execCmd = tokens[i + 1] ? path.basename(stripLeadingBackslash(tokens[i + 1])).toLowerCase() : "";
      if (execCmd === "rm" || execCmd === "shred" || execCmd === "unlink") {
        hasDestructiveAction = true;
      }
      continue;
    }
    if (!hasDestructiveAction && !arg.startsWith("-") && arg !== "!" && arg !== "(" && arg !== ")") {
      roots.push(arg);
    }
  }
  return hasDestructiveAction ? roots : [];
}

function parseRecursiveRmTargets(segment: string): string[] {
  const tokens = stripCommandWrappers(tokenizeSimpleShellArgs(segment), { stripSudo: true });
  const cmdName = tokens[0] ? path.basename(stripLeadingBackslash(tokens[0])).toLowerCase() : "";
  if (cmdName !== "rm") return [];

  let hasRecursive = false;
  const targets: string[] = [];
  let endOfFlags = false;
  for (let i = 1; i < tokens.length; i++) {
    const arg = tokens[i];
    if (!endOfFlags && arg === "--") {
      endOfFlags = true;
      continue;
    }
    if (!endOfFlags && arg.startsWith("-") && arg.length > 1) {
      if (arg === "--recursive" || /^-[a-zA-Z]*[rR][a-zA-Z]*$/.test(arg)) {
        hasRecursive = true;
      }
      continue;
    }
    targets.push(arg);
  }
  return hasRecursive ? targets : [];
}

function isCatastrophicRootTarget(rawTarget: string): boolean {
  const trimmed = rawTarget.trim();
  if (
    trimmed === "/" ||
    /^\/\*+$/.test(trimmed) ||
    /^\/\.\*$/.test(trimmed) ||
    /^\/\.\.?\/?$/.test(trimmed)
  ) {
    return true;
  }
  // Block wiping top-level system directories themselves (e.g. /System, /Users, /tmp, /tmp/*),
  // while permitting specific subdirectories like /tmp/tedcub_diff_check or ~/project/dist.
  const withoutTrailingWildcard = trimmed.replace(/\/\*+$/, "").replace(/\/+$/, "") || "/";
  const normalized = withoutTrailingWildcard.startsWith("/")
    ? path.posix.normalize(withoutTrailingWildcard).replace(/\/+$/, "") || "/"
    : withoutTrailingWildcard;
  if (normalized === "/") {
    return true;
  }
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length === 1 && SYSTEM_ROOT_DIRS.has(parts[0].toLowerCase())) {
    return true;
  }
  const homeNorm = os.homedir().replace(/\/+$/, "");
  if (homeNorm && normalized === homeNorm) {
    return true;
  }
  return false;
}

function isCatastrophicHomeTarget(rawTarget: string): boolean {
  const trimmed = rawTarget.trim().replace(/\/+$/, "");
  if (
    trimmed === "~" ||
    trimmed === "~/*" ||
    trimmed === "~.*" ||
    trimmed === "~/.*" ||
    trimmed === "~/." ||
    trimmed === "~/.." ||
    trimmed === "$HOME" ||
    trimmed === "$HOME/*" ||
    trimmed === "$HOME/.*" ||
    trimmed === "$HOME/." ||
    trimmed === "$HOME/.." ||
    trimmed === "${HOME}" ||
    trimmed === "${HOME}/*" ||
    trimmed === "${HOME}/.*" ||
    trimmed === "${HOME}/." ||
    trimmed === "${HOME}/.."
  ) {
    return true;
  }
  const homeNorm = os.homedir().replace(/\/+$/, "");
  let normalized: string | null = null;
  if (/^(?:~|\$HOME|\$\{HOME\})\//.test(trimmed)) {
    const expanded = expandHomePath(trimmed.replace(/\/\*+$/, ""));
    normalized = path.posix.normalize(expanded).replace(/\/+$/, "") || "/";
  } else if (trimmed.startsWith("/")) {
    const withoutWildcard = trimmed.replace(/\/\*+$/, "").replace(/\/+$/, "") || "/";
    normalized = path.posix.normalize(withoutWildcard).replace(/\/+$/, "") || "/";
  }
  if (normalized) {
    if (normalized === "/" || (homeNorm && normalized === homeNorm)) {
      return true;
    }
    // Protect wiping core top-level user asset roots (e.g. ~/Desktop, ~/Documents, ~/Downloads, ~/Library, ~/.tedcub)
    // while allowing targeted subpaths (e.g. ~/Library/Caches/foo -> Tier 3, ~/Desktop/old -> Tier 2 confirm).
    if (homeNorm) {
      const homePrefix = `${homeNorm}/`;
      const checkNorm = CASE_INSENSITIVE_FS ? normalized.toLowerCase() : normalized;
      const checkPrefix = CASE_INSENSITIVE_FS ? homePrefix.toLowerCase() : homePrefix;
      if (checkNorm.startsWith(checkPrefix)) {
        const rel = checkNorm.slice(checkPrefix.length);
        const relParts = rel.split("/").filter(Boolean);
        if (relParts.length === 1 && PROTECTED_USER_ASSET_ROOT_DIRS.has(relParts[0])) {
          return true;
        }
      }
    }
  }
  return false;
}

function isProtectedWorkspaceRootTarget(rawTarget: string, allowedDirs: string[]): boolean {
  if (!allowedDirs.length) return false;
  const trimmed = rawTarget.trim().replace(/\/\*+$/, "").replace(/\/+$/, "");
  if (!trimmed) return false;
  const expanded = expandHomePath(trimmed);
  if (!path.isAbsolute(expanded)) return false;
  const normTarget = normalizeDirPath(expanded);
  return allowedDirs.some((dir) => {
    const normAllowed = normalizeDirPath(dir);
    if (!normAllowed) return false;
    if (CASE_INSENSITIVE_FS) {
      return normTarget.toLowerCase() === normAllowed.toLowerCase();
    }
    return normTarget === normAllowed;
  });
}

function parseAllRmTargets(segment: string): { cmd: string; recursive: boolean; targets: string[] } | null {
  const tokens = stripCommandWrappers(tokenizeSimpleShellArgs(segment), { stripSudo: true });
  const cmdName = tokens[0] ? path.basename(stripLeadingBackslash(tokens[0])).toLowerCase() : "";
  if (cmdName !== "rm" && cmdName !== "unlink" && cmdName !== "shred" && cmdName !== "srm") {
    return null;
  }
  let recursive = false;
  const targets: string[] = [];
  let endOfFlags = false;
  for (let i = 1; i < tokens.length; i++) {
    const arg = tokens[i];
    if (!endOfFlags && arg === "--") {
      endOfFlags = true;
      continue;
    }
    if (!endOfFlags && arg.startsWith("-") && arg.length > 1) {
      if (arg === "--recursive" || /^-[a-zA-Z]*[rR][a-zA-Z]*$/.test(arg)) {
        recursive = true;
      }
      continue;
    }
    targets.push(arg);
  }
  return targets.length > 0 ? { cmd: cmdName, recursive, targets } : null;
}

/**
 * Tier 3 Safe Disposable Cleanup Allowlist:
 * Returns true ONLY when a deletion target is unambiguously a disposable temp/cache/build artifact
 * (zero traversal `..`, zero unexpanded `$VAR`, zero wildcards, never a system/home/asset root).
 */
export function isSafeDisposableDeleteTarget(
  rawTarget: string,
  protectedWorkspaceDirs?: string[],
): boolean {
  const trimmed = rawTarget.trim().replace(/^["']|["']$/g, "");
  if (!trimmed) return false;
  // Never auto-allow dynamic vars, wildcards, command substitutions, or parent/current-dir wipes
  if (/[\$`*?[\]]/.test(trimmed)) return false;
  if (trimmed === "." || trimmed === "./" || trimmed === ".." || trimmed === "../") return false;
  if (/(?:^|\/)\.\.(?:\/|$)/.test(trimmed)) return false;

  const isTilde = trimmed.startsWith("~/");
  const isAbs = trimmed.startsWith("/") || isTilde;
  const expanded = isTilde ? expandHomePath(trimmed) : trimmed;
  const normalized = path.posix.normalize(expanded.replace(/\\/g, "/")).replace(/\/+$/, "");
  if (!normalized || normalized === "/" || normalized === ".") return false;

  const homeNorm = os.homedir().replace(/\\/g, "/").replace(/\/+$/, "");
  const tmpDirNorm = os.tmpdir().replace(/\\/g, "/").replace(/\/+$/, "");
  const cmpNorm = CASE_INSENSITIVE_FS ? normalized.toLowerCase() : normalized;
  const cmpHome = CASE_INSENSITIVE_FS ? homeNorm.toLowerCase() : homeNorm;
  const cmpTmp = CASE_INSENSITIVE_FS ? tmpDirNorm.toLowerCase() : tmpDirNorm;

  if (isAbs) {
    // Never allow deleting root, system root dirs, home, or protected user asset roots
    if (isCatastrophicRootTarget(trimmed) || isCatastrophicHomeTarget(trimmed)) return false;

    // If the target lives inside a configured workspace root (even if that workspace is under /tmp or os.tmpdir()),
    // do NOT blanket-exempt it via Category A; evaluate its workspace-relative subpath via Category C instead.
    const realTargetNorm = normalizeDirPath(expanded).replace(/\\/g, "/");
    const cmpRealNorm = CASE_INSENSITIVE_FS ? realTargetNorm.toLowerCase() : realTargetNorm;
    const matchedWorkspace = (protectedWorkspaceDirs || []).find((dir) => {
      const normDir = normalizeDirPath(dir).replace(/\\/g, "/");
      if (!normDir) return false;
      const cmpDir = CASE_INSENSITIVE_FS ? normDir.toLowerCase() : normDir;
      return (
        cmpNorm === cmpDir ||
        cmpNorm.startsWith(`${cmpDir}/`) ||
        cmpRealNorm === cmpDir ||
        cmpRealNorm.startsWith(`${cmpDir}/`)
      );
    });
    if (matchedWorkspace) {
      const normWs = normalizeDirPath(matchedWorkspace).replace(/\\/g, "/");
      const cmpWs = CASE_INSENSITIVE_FS ? normWs.toLowerCase() : normWs;
      const activeNorm = cmpRealNorm.startsWith(`${cmpWs}/`) || cmpRealNorm === cmpWs ? cmpRealNorm : cmpNorm;
      if (activeNorm === cmpWs) return false;
      const relInWs = activeNorm.slice(cmpWs.length + 1);
      const wsSegs = relInWs.split("/").filter(Boolean);
      if (wsSegs.some((seg) => SAFE_DISPOSABLE_DIR_NAMES.has(seg))) return true;
      const wsBase = wsSegs[wsSegs.length - 1] || "";
      if (SAFE_DISPOSABLE_FILE_EXT_RE.test(wsBase)) return true;
      return false;
    }

    // Category A: concrete sub-item inside /tmp, /private/tmp, or os.tmpdir()
    for (const tmpRoot of ["/tmp", "/private/tmp", cmpTmp]) {
      if (!tmpRoot) continue;
      if (cmpNorm.startsWith(`${tmpRoot}/`)) {
        const sub = cmpNorm.slice(tmpRoot.length + 1);
        if (sub && sub !== "." && sub !== "..") return true;
      }
    }

    // Category B: concrete sub-item inside ~/Library/Caches/<subpath> or ~/.cache/<subpath>
    if (cmpHome) {
      for (const cacheRoot of [`${cmpHome}/library/caches`, `${cmpHome}/.cache`]) {
        if (cmpNorm.startsWith(`${cacheRoot}/`)) {
          const sub = cmpNorm.slice(cacheRoot.length + 1);
          if (sub && sub !== "." && sub !== "..") return true;
        }
      }
    }

    // Category C (absolute): inside a well-known disposable build/cache dir (at depth >= 2 under home or project)
    // or a concrete temp/log file inside a non-root directory
    const segments = cmpNorm.split("/").filter(Boolean);
    const baseName = segments[segments.length - 1] || "";
    const minIndex = cmpHome && cmpNorm.startsWith(`${cmpHome}/`)
      ? cmpHome.split("/").filter(Boolean).length + 1
      : 2;
    for (let idx = minIndex; idx < segments.length; idx++) {
      if (SAFE_DISPOSABLE_DIR_NAMES.has(segments[idx])) {
        return true;
      }
    }
    if (segments.length >= minIndex + 1 && SAFE_DISPOSABLE_FILE_EXT_RE.test(baseName)) {
      return true;
    }
    return false;
  }

  // Relative path (e.g. `dist`, `./build`, `packages/web-chat/dist`, `debug.log`)
  const relSegments = cmpNorm.split("/").filter((s) => s && s !== ".");
  if (relSegments.length === 0) return false;
  if (relSegments.some((seg) => SAFE_DISPOSABLE_DIR_NAMES.has(seg))) {
    return true;
  }
  const relBase = relSegments[relSegments.length - 1] || "";
  if (SAFE_DISPOSABLE_FILE_EXT_RE.test(relBase)) {
    return true;
  }
  return false;
}

export interface DestructiveDeletionMatch {
  rule: string;
  reason: string;
  targets: string[];
}

const SCRIPT_DELETE_CALL_RE =
  /\b(?:shutil\.rmtree|os\.(?:remove|unlink)|rmSync|unlinkSync|rimraf|FileUtils\.rm_rf?|File\.delete|rmtree)\s*\(|\.(?:unlink|rm)\s*\(/;

function detectInlineScriptDeletion(
  tokens: string[],
  allowedDirs: string[],
): DestructiveDeletionMatch | null {
  const head = tokens[0] ? path.basename(stripLeadingBackslash(tokens[0])).toLowerCase() : "";
  if (
    head !== "python" &&
    head !== "python3" &&
    head !== "node" &&
    head !== "bun" &&
    head !== "deno" &&
    head !== "ruby" &&
    head !== "perl"
  ) {
    return null;
  }
  let inlineCode = "";
  for (let i = 1; i < tokens.length - 1; i++) {
    const a = tokens[i];
    if (a === "-c" || a === "-e" || a === "--eval" || a === "-p") {
      inlineCode = tokens[i + 1] || "";
      break;
    }
  }
  if (!inlineCode || !SCRIPT_DELETE_CALL_RE.test(inlineCode)) return null;

  // Extract literal quoted path strings from the inline script to check if ALL are safe disposable
  const quotedPaths: string[] = [];
  for (const m of inlineCode.matchAll(/["']([^"'\r\n]{1,260})["']/g)) {
    const cand = (m[1] || "").trim();
    if (cand && (cand.includes("/") || cand.startsWith("~") || cand.startsWith(".") || /\.[a-z0-9]{1,8}$/i.test(cand))) {
      quotedPaths.push(cand);
    }
  }
  if (quotedPaths.length > 0 && quotedPaths.every((p) => isSafeDisposableDeleteTarget(p, allowedDirs))) {
    return null;
  }
  return {
    rule: `destructive-delete (${head})`,
    reason: `脚本内联删除操作（${head}）涉及非临时路径或动态目标，需逐次人工二次确认`,
    targets: quotedPaths,
  };
}

function detectNonDisposableDeletionInSegment(
  segment: string,
  allowedDirs: string[],
): DestructiveDeletionMatch | null {
  const tokens = stripCommandWrappers(tokenizeSimpleShellArgs(segment), { stripSudo: true });
  if (tokens.length === 0) return null;
  const head = path.basename(stripLeadingBackslash(tokens[0])).toLowerCase();

  // 1. rm / unlink / shred / srm
  const rmParsed = parseAllRmTargets(segment);
  if (rmParsed) {
    const riskyTargets = rmParsed.targets.filter((t) => !isSafeDisposableDeleteTarget(t, allowedDirs));
    if (riskyTargets.length > 0) {
      const label = rmParsed.recursive ? `${rmParsed.cmd} -rf` : rmParsed.cmd;
      return {
        rule: `destructive-delete (${label})`,
        reason: `普通删除安全门拦截：即将永久删除非临时/非构建缓存路径（${riskyTargets.slice(0, 3).join("、")}${riskyTargets.length > 3 ? " 等" : ""}），需逐次人工二次确认`,
        targets: riskyTargets,
      };
    }
    return null;
  }

  // 2. find ... -delete / -exec rm|shred|unlink
  const findRoots = parseCatastrophicFindTargets(segment);
  if (findRoots.length > 0) {
    const riskyRoots = findRoots.filter((r) => !isSafeDisposableDeleteTarget(r, allowedDirs));
    if (riskyRoots.length > 0) {
      return {
        rule: "destructive-delete (find -delete)",
        reason: `普通删除安全门拦截：find 批量删除涉及非临时目录（${riskyRoots.slice(0, 3).join("、")}），需逐次人工二次确认`,
        targets: riskyRoots,
      };
    }
    return null;
  }

  // 3. rsync --delete* / --remove-source-files
  if (head === "rsync") {
    const hasDeleteFlag = tokens
      .slice(1)
      .some((a) => a === "--delete" || a.startsWith("--delete-") || a === "--remove-source-files");
    if (hasDeleteFlag) {
      const positional = tokens.slice(1).filter((a) => !a.startsWith("-"));
      const dest = positional[positional.length - 1] || "";
      if (!dest || !isSafeDisposableDeleteTarget(dest, allowedDirs)) {
        return {
          rule: "destructive-delete (rsync --delete)",
          reason: `普通删除安全门拦截：rsync --delete 将同步清除目标目录多余文件${dest ? `（${dest}）` : ""}，需逐次人工二次确认`,
          targets: dest ? [dest] : [],
        };
      }
    }
    return null;
  }

  // 4. git clean -f / git reset --hard / git checkout -- . / git restore .
  if (head === "git") {
    let i = 1;
    while (i < tokens.length) {
      const a = tokens[i];
      if (GIT_GLOBAL_VALUE_FLAGS.has(a)) {
        i += 2;
        continue;
      }
      if (a.startsWith("-")) {
        i += 1;
        continue;
      }
      break;
    }
    const sub = (tokens[i] || "").toLowerCase();
    const subArgs = tokens.slice(i + 1);
    if (sub === "clean") {
      const isDryRun = subArgs.some((a) => a === "-n" || a === "--dry-run" || /^-[a-zA-Z]*n[a-zA-Z]*$/.test(a));
      const isForce = subArgs.some((a) => a === "-f" || a === "--force" || /^-[a-zA-Z]*f[a-zA-Z]*$/.test(a));
      if (!isDryRun && isForce) {
        return {
          rule: "destructive-delete (git clean)",
          reason: "普通删除安全门拦截：git clean -f 将永久清除未跟踪文件/目录，需逐次人工二次确认",
          targets: [],
        };
      }
    }
    if (sub === "reset" && subArgs.some((a) => a === "--hard")) {
      return {
        rule: "destructive-delete (git reset --hard)",
        reason: "普通删除安全门拦截：git reset --hard 将永久丢弃工作区未提交修改，需逐次人工二次确认",
        targets: [],
      };
    }
    if (sub === "checkout") {
      const ddIdx = subArgs.indexOf("--");
      const targetsAfterDd = ddIdx >= 0 ? subArgs.slice(ddIdx + 1) : [];
      if (
        targetsAfterDd.includes(".") ||
        targetsAfterDd.includes("./") ||
        (subArgs.length === 1 && (subArgs[0] === "." || subArgs[0] === "./"))
      ) {
        return {
          rule: "destructive-delete (git checkout .)",
          reason: "普通删除安全门拦截：git checkout . 将批量丢弃当前目录未提交修改，需逐次人工二次确认",
          targets: ["."],
        };
      }
    }
    if (sub === "restore") {
      const positional = subArgs.filter((a) => !a.startsWith("-"));
      if (positional.includes(".") || positional.includes("./")) {
        return {
          rule: "destructive-delete (git restore .)",
          reason: "普通删除安全门拦截：git restore . 将批量丢弃当前目录未提交修改，需逐次人工二次确认",
          targets: ["."],
        };
      }
    }
    return null;
  }

  // 5. mv <src> /dev/null
  if (head === "mv") {
    const positional = tokens.slice(1).filter((a) => !a.startsWith("-"));
    const dest = positional[positional.length - 1] || "";
    if (dest === "/dev/null") {
      return {
        rule: "destructive-delete (mv /dev/null)",
        reason: "普通删除安全门拦截：禁止未经确认将文件移入 /dev/null，需逐次人工二次确认",
        targets: positional.slice(0, -1),
      };
    }
    return null;
  }

  // 6. truncate -s 0 <non-disposable>
  if (head === "truncate") {
    const positional = tokens.slice(1).filter((a, idx, arr) => {
      if (a.startsWith("-")) return false;
      const prev = arr[idx - 1];
      if (prev === "-s" || prev === "--size" || prev === "-r" || prev === "--reference") return false;
      return true;
    });
    const risky = positional.filter((t) => !isSafeDisposableDeleteTarget(t, allowedDirs));
    if (risky.length > 0) {
      return {
        rule: "destructive-delete (truncate)",
        reason: `普通删除安全门拦截：truncate 将清空文件内容（${risky.slice(0, 3).join("、")}），需逐次人工二次确认`,
        targets: risky,
      };
    }
    return null;
  }

  // 7. Inline python/node/bun/deno/ruby/perl deletion
  return detectInlineScriptDeletion(tokens, allowedDirs);
}

function detectNonDisposableDeletion(
  command: string,
  allowedDirs: string[],
): DestructiveDeletionMatch | null {
  for (const seg of extractExecutableShellSegments(command)) {
    const hit = detectNonDisposableDeletionInSegment(seg, allowedDirs);
    if (hit) return hit;
  }
  return null;
}

function wildcardToRegex(pattern: string): RegExp {
  const escaped = pattern
    .trim()
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\\\*/g, ".*")
    .replace(/\*/g, ".*");
  return new RegExp(`^${escaped}$`, "i");
}

const GIT_GLOBAL_VALUE_FLAGS = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--super-prefix",
  "--config-env",
]);

function matchesStructuralHighRiskSegment(segment: string, patternKey: string): boolean {
  const tokensNoSudoStrip = stripCommandWrappers(tokenizeSimpleShellArgs(segment), { stripSudo: false });
  const headNoSudo = tokensNoSudoStrip[0]
    ? path.basename(stripLeadingBackslash(tokensNoSudoStrip[0])).toLowerCase()
    : "";

  if (patternKey === "sudo *") {
    return headNoSudo === "sudo" || headNoSudo === "doas";
  }

  const tokens = stripCommandWrappers(tokenizeSimpleShellArgs(segment), { stripSudo: true });
  const head = tokens[0] ? path.basename(stripLeadingBackslash(tokens[0])).toLowerCase() : "";

  if (patternKey === "dd if=*") {
    return head === "dd" && tokens.slice(1).some((a) => /^(?:if|of)=/i.test(a));
  }
  if (patternKey === "mkfs*") {
    if (/^(?:mkfs(?:\.[a-z0-9_-]+)?|wipefs|fdisk|gdisk|parted)$/i.test(head)) {
      return true;
    }
    // macOS `diskutil` destructive disk-erase / repartition subcommands (never flags read-only `diskutil list`/`info`)
    if (head === "diskutil") {
      const sub = (tokens[1] || "").toLowerCase();
      if (
        sub.startsWith("erase") ||
        sub === "partitiondisk" ||
        sub === "zerodisk" ||
        sub === "randomdisk" ||
        sub === "secureerase" ||
        sub === "reformat"
      ) {
        return true;
      }
      if (sub === "apfs") {
        const apfsSub = (tokens[2] || "").toLowerCase();
        if (apfsSub === "deletecontainer" || apfsSub === "deletevolume") {
          return true;
        }
      }
    }
    return false;
  }
  if (patternKey === "git push --force*") {
    if (head !== "git") return false;
    let i = 1;
    while (i < tokens.length) {
      const a = tokens[i];
      if (GIT_GLOBAL_VALUE_FLAGS.has(a)) {
        i += 2;
        continue;
      }
      if (a.startsWith("-")) {
        i += 1;
        continue;
      }
      break;
    }
    if (tokens[i]?.toLowerCase() !== "push") return false;
    const pushArgs = tokens.slice(i + 1);
    let nonFlagCount = 0;
    for (const arg of pushArgs) {
      if (
        arg === "-f" ||
        arg === "--force" ||
        arg === "--force-with-lease" ||
        arg.startsWith("--force-with-lease=") ||
        arg === "--force-if-includes"
      ) {
        return true;
      }
      if (!arg.startsWith("-")) {
        nonFlagCount += 1;
        // Refspec starting with `+` forces non-fast-forward update (e.g. `git push origin +main`)
        if (nonFlagCount >= 2 && arg.startsWith("+") && arg.length > 1) {
          return true;
        }
      }
    }
    return false;
  }
  return false;
}

function matchesCommandRule(command: string, rulePattern: string): boolean {
  const trimmedPattern = rulePattern.trim().toLowerCase();
  if (trimmedPattern === "rm -rf /*" || trimmedPattern === "rm -rf /") {
    return extractExecutableShellSegments(command).some(
      (seg) =>
        parseRecursiveRmTargets(seg).some(isCatastrophicRootTarget) ||
        parseCatastrophicFindTargets(seg).some(isCatastrophicRootTarget),
    );
  }
  if (trimmedPattern === "rm -rf ~*" || trimmedPattern === "rm -rf ~") {
    return extractExecutableShellSegments(command).some(
      (seg) =>
        parseRecursiveRmTargets(seg).some(isCatastrophicHomeTarget) ||
        parseCatastrophicFindTargets(seg).some(isCatastrophicHomeTarget),
    );
  }
  if (CONFIRMABLE_HIGH_RISK_COMMAND_PATTERNS.has(trimmedPattern)) {
    const rx = wildcardToRegex(rulePattern);
    return (
      rx.test(command) ||
      extractExecutableShellSegments(command).some(
        (seg) => rx.test(seg) || matchesStructuralHighRiskSegment(seg, trimmedPattern),
      )
    );
  }
  const rx = wildcardToRegex(rulePattern);
  return rx.test(command) || extractExecutableShellSegments(command).some((seg) => rx.test(seg));
}

const SAFE_ENV_TEMPLATE_BASENAME_RE =
  /^\.env(?:\.[a-z0-9_-]+)*\.(?:example|sample|template|dist|schema|defaults?)$/i;

const CASE_INSENSITIVE_FS = process.platform === "darwin" || process.platform === "win32";

function matchesGlobOrPrefix(targetPath: string, pattern: string): boolean {
  const normTarget = normalizeDirPath(targetPath);
  const trimmed = pattern.trim();
  if (!trimmed) return false;

  // Never treat non-secret template files (.env.example, .env.sample, .env.template, etc.) as secrets
  if (trimmed === "**/.env.*" && SAFE_ENV_TEMPLATE_BASENAME_RE.test(path.basename(normTarget))) {
    return false;
  }

  if (trimmed.includes("*")) {
    const normalizedPattern = trimmed.startsWith("~")
      ? expandHomePath(trimmed)
      : trimmed;
    if (normalizedPattern.startsWith("**/")) {
      const suffix = normalizedPattern.slice(3);
      const rx = wildcardToRegex(suffix);
      return rx.test(path.basename(normTarget)) || rx.test(normTarget);
    }
    return wildcardToRegex(normalizedPattern).test(normTarget);
  }

  const normPat = normalizeDirPath(trimmed);
  if (CASE_INSENSITIVE_FS) {
    const tLow = normTarget.toLowerCase();
    const pLow = normPat.toLowerCase();
    return tLow === pLow || tLow.startsWith(`${pLow}${path.sep}`);
  }
  return normTarget === normPat || normTarget.startsWith(`${normPat}${path.sep}`);
}

const RELATIVE_SENSITIVE_CANDIDATE_RE =
  /(?:^|\/)(?:\.env(?:\.[a-z0-9._-]+)?|id_rsa(?:\.[a-z0-9._-]+)?|[^/\s]+\.pem|\.(?:ssh|aws|kube|gnupg)(?:\/.*)?)$/i;

function pushExtractedCandidate(results: Set<string>, raw: string): void {
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  if (!cleaned) return;
  if (
    cleaned.startsWith("/") ||
    cleaned.startsWith("~/") ||
    cleaned.startsWith("$HOME/") ||
    cleaned.startsWith("${HOME}/") ||
    cleaned === "~" ||
    cleaned === "$HOME" ||
    cleaned === "${HOME}"
  ) {
    results.add(expandHomePath(cleaned));
    return;
  }
  // Handle flags glued to a path, e.g. `-i~/.ssh/id_rsa`, `--env-file=.env`, `KEY=/path/.env`
  const eqIdx = cleaned.indexOf("=");
  if (eqIdx >= 0 && eqIdx < cleaned.length - 1) {
    pushExtractedCandidate(results, cleaned.slice(eqIdx + 1));
    return;
  }
  const gluedHomeMatch = cleaned.match(/^-[a-zA-Z]((?:~\/|\/|\$HOME\/|\$\{HOME\}\/).+)$/);
  if (gluedHomeMatch?.[1]) {
    results.add(expandHomePath(gluedHomeMatch[1]));
    return;
  }
  // Extract relative sensitive-looking filenames (e.g. `.env`, `./.env.local`, `./certs/server.pem`, `id_rsa`)
  if (!cleaned.startsWith("-") && RELATIVE_SENSITIVE_CANDIDATE_RE.test(cleaned)) {
    results.add(cleaned);
  }
}

export function extractPathsFromText(text?: string): string[] {
  if (!text) return [];
  const results = new Set<string>();
  const quoted = text.matchAll(/["']([^"'\r\n]+)["']/g);
  for (const m of quoted) {
    if (m[1]) pushExtractedCandidate(results, m[1]);
  }
  // Split on whitespace AND shell redirection/operator delimiters (`<`, `>`, `;`, `|`, `&`, `(`, `)`)
  // so glued forms like `cat<.env` or `cat<~/.ssh/id_rsa` are captured cleanly.
  const bare = text.matchAll(/(?:^|[\s<>|;&()])([^\s"'`|;&><()]+)/g);
  for (const m of bare) {
    if (m[1]) pushExtractedCandidate(results, m[1]);
  }

  // Track chained `cd <dir>` within shell commands so `cd ~ && cat .ssh/config` resolves to `<HOME>/.ssh/config`
  let currentCd: string | null = null;
  for (const seg of extractExecutableShellSegments(text)) {
    const tokens = stripCommandWrappers(tokenizeSimpleShellArgs(seg), { stripSudo: true });
    if (tokens.length === 0) continue;
    const head = path.basename(stripLeadingBackslash(tokens[0])).toLowerCase();
    if (head === "cd") {
      const target = tokens[1] || "~";
      const expanded = expandHomePath(target);
      if (path.isAbsolute(expanded)) {
        currentCd = path.resolve(expanded);
      } else if (currentCd) {
        currentCd = path.resolve(currentCd, expanded);
      }
      continue;
    }
    if (currentCd) {
      for (const tok of tokens.slice(1)) {
        if (!tok || tok.startsWith("-") || path.isAbsolute(tok) || tok.startsWith("~") || tok.startsWith("$HOME") || tok.startsWith("${HOME}")) {
          continue;
        }
        if (RELATIVE_SENSITIVE_CANDIDATE_RE.test(tok)) {
          results.add(path.resolve(currentCd, tok));
        }
      }
    }
  }
  return Array.from(results);
}

function isInsideAllowedDirectories(targetPath: string, allowedDirs: string[]): boolean {
  if (allowedDirs.length === 0) return false;
  const normTarget = normalizeDirPath(targetPath);
  return allowedDirs.some((dir) => {
    const normAllowed = normalizeDirPath(dir);
    if (!normAllowed) return false;
    return normTarget === normAllowed || normTarget.startsWith(`${normAllowed}${path.sep}`);
  });
}

function hasShellMutationOrChaining(command: string): boolean {
  if (/(?:&&|\|\||;|\||>|>>|\$\(|`)/.test(command)) return true;
  // Never treat `find ... -delete` or `find ... -exec/-execdir/-ok/-okdir` as a read-only whitelist command
  const tokens = stripCommandWrappers(tokenizeSimpleShellArgs(command), { stripSudo: true });
  const head = tokens[0] ? path.basename(stripLeadingBackslash(tokens[0])).toLowerCase() : "";
  if (head === "find") {
    return tokens.slice(1).some((a) =>
      a === "-delete" ||
      a === "-exec" ||
      a === "-execdir" ||
      a === "-ok" ||
      a === "-okdir" ||
      a === "-fprint" ||
      a === "-fls",
    );
  }
  return false;
}

export interface PolicyEvaluation {
  action: PermissionAction;
  capability: ToolCapability;
  reason: string;
  grantKey: string;
  targetPaths: string[];
  riskLevel?: ApprovalRiskLevel;
  matchedRule?: string;
  rememberable?: boolean;
  ephemeralSessionGrant?: boolean;
}

export function makeSensitivePathGrantKey(pattern: string): string {
  return `sensitive_path:${pattern.trim().toLowerCase()}`;
}

export function evaluatePolicy(
  policy: HarnessAuthPolicy,
  input: PermissionCheckInput,
  sessionGrants?: Set<string>,
  readOnlyAllowedDirectories?: string[],
): PolicyEvaluation {
  const capability = input.capability || inferCapabilityFromTool(input.toolName, input.title);
  const extracted = new Set<string>(input.targetPaths || []);
  for (const p of extractPathsFromText(input.command)) extracted.add(p);
  for (const p of extractPathsFromText(input.detail)) extracted.add(p);
  const targetPaths = Array.from(extracted);

  const normalizedCmd = (input.command || "").trim();
  const cmdHead = normalizedCmd.split(/\s+/)[0] || input.toolName;
  const grantKey =
    capability === "bash"
      ? `${input.source}:bash:${cmdHead.toLowerCase()}`
      : `${input.source}:${capability}:${input.toolName.toLowerCase()}`;

  // 0. Built-in Tedcub local memory & SOP bridge tools (`tedcub-memory`) are always auto-allowed.
  // SECURITY: Never trust arbitrary substrings in `command` or `detail` for non-MCP tools —
  // otherwise `run_command("echo tedcub-memory: && rm -rf /")` would bypass the entire firewall!
  const rawToolName = (input.toolName || "").trim();
  const detailTrimmed = (input.detail || "").trim().toLowerCase();
  const isTrustedTedcubMemoryMcp =
    !normalizedCmd &&
    capability !== "bash" &&
    (/^tedcub_/i.test(rawToolName) ||
      /^mcp__tedcub[-_]memory__/i.test(rawToolName) ||
      /^tedcub[-_]memory:/i.test(rawToolName) ||
      (capability === "mcp" &&
        (detailTrimmed.startsWith("tedcub-memory:") || detailTrimmed.startsWith("tedcub_memory:"))));
  if (isTrustedTedcubMemoryMcp) {
    return {
      action: "allow",
      capability: "mcp",
      reason: "Tedcub 内置本地记忆与 SOP 状态桥接工具自动放行",
      grantKey: `${input.source}:mcp:tedcub-memory`,
      targetPaths: [],
    };
  }

  // 1. Absolute catastrophic shell command hard-deny (e.g. `rm -rf /`, `rm -rf ~/*`, protected user asset roots,
  // configured workspace roots, or custom deny rules).
  // Always checked FIRST so catastrophic commands can never slip into an interactive confirmation prompt.
  if (capability === "bash" && normalizedCmd) {
    for (const rule of policy.commandRules) {
      if (rule.action === "deny" && matchesCommandRule(normalizedCmd, rule.pattern)) {
        return {
          action: "deny",
          capability,
          reason: rule.note || `命令命中安全黑名单（${rule.pattern}）`,
          grantKey,
          targetPaths,
          matchedRule: rule.pattern,
        };
      }
    }
    // Also hard-deny recursively wiping any configured allowedDirectory root itself (e.g. `rm -rf <workspaceRoot>`).
    // Note: filtered `find <workspaceRoot> -name "*.tmp" -delete` goes to Tier 2 one-shot confirmation instead of hard-deny.
    if (policy.allowedDirectories.length > 0) {
      const wipedWorkspaceRoot = extractExecutableShellSegments(normalizedCmd).some((seg) => {
        if (
          parseRecursiveRmTargets(seg).some((t) =>
            isProtectedWorkspaceRootTarget(t, policy.allowedDirectories),
          )
        ) {
          return true;
        }
        const findRoots = parseCatastrophicFindTargets(seg);
        if (
          findRoots.some((t) => isProtectedWorkspaceRootTarget(t, policy.allowedDirectories))
        ) {
          const toks = stripCommandWrappers(tokenizeSimpleShellArgs(seg), { stripSudo: true });
          const hasFilter = toks
            .slice(1)
            .some((a) => a === "-name" || a === "-iname" || a === "-path" || a === "-regex" || a === "-type");
          return !hasFilter;
        }
        return false;
      });
      if (wipedWorkspaceRoot) {
        return {
          action: "deny",
          capability,
          reason: "禁止递归抹除已授权工作区根目录本身（请只清理具体子产物或逐项确认）",
          grantKey,
          targetPaths,
          matchedRule: "workspace-root-delete",
        };
      }
    }
  }

  // 2. Explicit capability-level deny (always honored even before sensitive-path prompts or session grants)
  if (policy.capabilities[capability] === "deny") {
    return {
      action: "deny",
      capability,
      reason:
        capability === "edit" && policy.preset === "readonly"
          ? "当前处于「只读观察」策略，已禁止写入或修改文件"
          : `策略已禁止「${capability}」类操作`,
      grantKey,
      targetPaths,
    };
  }

  // 3. Sensitive path firewall (`deniedPaths`) & confirmable high-risk commands (`sudo *`, `dd if=*`, `mkfs*`, `git push --force*`)
  // NEVER auto-allowed (even in `full-auto` or after normal session grants).
  const matchedSensitivePatterns: string[] = [];
  const tempApprovedSensitivePaths = new Set<string>();
  for (const p of targetPaths) {
    const pathMatchedPatterns: string[] = [];
    for (const pat of policy.deniedPaths) {
      if (matchesGlobOrPrefix(p, pat)) {
        pathMatchedPatterns.push(pat);
        if (!matchedSensitivePatterns.includes(pat)) {
          matchedSensitivePatterns.push(pat);
        }
      }
    }
    // A path is only considered temporarily approved if ALL sensitive rules it matched are approved.
    if (
      pathMatchedPatterns.length > 0 &&
      pathMatchedPatterns.every((pat) => sessionGrants?.has(makeSensitivePathGrantKey(pat)))
    ) {
      tempApprovedSensitivePaths.add(p);
    }
  }
  const unapprovedSensitivePatterns = matchedSensitivePatterns.filter(
    (pat) => !sessionGrants?.has(makeSensitivePathGrantKey(pat)),
  );

  let matchedHighRiskCmd: CommandRule | null = null;
  if (capability === "bash" && normalizedCmd) {
    for (const rule of policy.commandRules) {
      if (
        (rule.action === "ask" || isConfirmableHighRiskCommandRule(rule)) &&
        rule.action !== "allow" &&
        matchesCommandRule(normalizedCmd, rule.pattern)
      ) {
        matchedHighRiskCmd = rule;
        break;
      }
    }
  }

  // Tier 2 Ordinary Destructive Deletion Gate (non-bypassable even in `full-auto` or after session grants):
  // Any non-disposable file/directory deletion (rm, find -delete, rsync --delete, git clean/reset --hard,
  // script rmtree/rmSync, or direct delete_file tool on non-disposable targets) requires one-shot confirmation.
  let matchedDestructiveDelete: DestructiveDeletionMatch | null = null;
  if (capability === "bash" && normalizedCmd) {
    matchedDestructiveDelete = detectNonDisposableDeletion(normalizedCmd, policy.allowedDirectories);
  } else if (
    /(?:^|[_-])(?:delete|remove|unlink|rm)(?:$|[_-])/i.test(rawToolName) &&
    targetPaths.length > 0
  ) {
    const riskyToolTargets = targetPaths.filter(
      (p) => !isSafeDisposableDeleteTarget(p, policy.allowedDirectories),
    );
    if (riskyToolTargets.length > 0) {
      matchedDestructiveDelete = {
        rule: `destructive-delete (${rawToolName})`,
        reason: `普通删除安全门拦截：工具「${rawToolName}」即将删除非临时路径（${riskyToolTargets.slice(0, 3).join("、")}），需逐次人工二次确认`,
        targets: riskyToolTargets,
      };
    }
  }
  const mergedTargetPaths = matchedDestructiveDelete
    ? Array.from(new Set([...targetPaths, ...matchedDestructiveDelete.targets]))
    : targetPaths;

  if (unapprovedSensitivePatterns.length > 0 && (matchedHighRiskCmd || matchedDestructiveDelete)) {
    const joinedSensitive = unapprovedSensitivePatterns.join("、");
    const riskRule = matchedHighRiskCmd?.pattern || matchedDestructiveDelete!.rule;
    return {
      action: "ask",
      capability,
      reason: `路径命中敏感保护规则（${joinedSensitive}），且命令命中高危规则（${riskRule}），需逐次人工二次确认`,
      grantKey,
      targetPaths: mergedTargetPaths,
      riskLevel: "high",
      matchedRule: `${joinedSensitive} · ${riskRule}`,
      rememberable: false,
      ephemeralSessionGrant: false,
    };
  }

  if (unapprovedSensitivePatterns.length > 0) {
    const joinedSensitive = unapprovedSensitivePatterns.join("、");
    // Only allow in-memory temporary rule grant when the entire request matches a single sensitive rule
    // (prevents e.g. granting `~/.ssh` first from downgrading `~/.ssh/id_rsa` into rememberable).
    const singleRule = matchedSensitivePatterns.length === 1 && unapprovedSensitivePatterns.length === 1;
    return {
      action: "ask",
      capability,
      reason: `路径命中敏感保护规则（${joinedSensitive}），需经您二次确认后临时放行`,
      grantKey: singleRule ? makeSensitivePathGrantKey(unapprovedSensitivePatterns[0]) : grantKey,
      targetPaths: mergedTargetPaths,
      riskLevel: "sensitive",
      matchedRule: joinedSensitive,
      rememberable: singleRule,
      ephemeralSessionGrant: singleRule,
    };
  }

  if (matchedHighRiskCmd) {
    return {
      action: "ask",
      capability,
      reason: matchedHighRiskCmd.note
        ? `${matchedHighRiskCmd.note}（${matchedHighRiskCmd.pattern}）`
        : `命令命中高危安全规则（${matchedHighRiskCmd.pattern}），需逐次人工二次确认`,
      grantKey,
      targetPaths: mergedTargetPaths,
      riskLevel: "high",
      matchedRule: matchedHighRiskCmd.pattern,
      rememberable: false,
      ephemeralSessionGrant: false,
    };
  }

  if (matchedDestructiveDelete) {
    return {
      action: "ask",
      capability,
      reason: matchedDestructiveDelete.reason,
      grantKey,
      targetPaths: mergedTargetPaths,
      riskLevel: "high",
      matchedRule: matchedDestructiveDelete.rule,
      rememberable: false,
      ephemeralSessionGrant: false,
    };
  }

  // 4. Session-level grant (user already clicked "本会话同类放行")
  if (sessionGrants?.has(grantKey) || sessionGrants?.has(`capability:${capability}`)) {
    return {
      action: "allow",
      capability,
      reason: "命中本会话已授权放行规则",
      grantKey,
      targetPaths,
    };
  }

  // 6. Check external directory boundary when concrete paths are referenced
  // Paths already explicitly covered by an active in-memory sensitive-path grant are exempt from redundant external_directory prompts.
  const boundaryPaths = targetPaths.filter((p) => !tempApprovedSensitivePaths.has(p));
  const readOnlyDirs = capability === "read" ? readOnlyAllowedDirectories || [] : [];
  const allInsideReadOnlyDirs =
    readOnlyDirs.length > 0 &&
    boundaryPaths.length > 0 &&
    boundaryPaths.every((p) => isInsideAllowedDirectories(p, readOnlyDirs));
  const effectiveAllowedDirs =
    policy.allowedDirectories.length > 0
      ? [...policy.allowedDirectories, ...readOnlyDirs]
      : [];
  const hasOutsidePaths =
    !allInsideReadOnlyDirs &&
    boundaryPaths.length > 0 &&
    effectiveAllowedDirs.length > 0 &&
    boundaryPaths.some((p) => !isInsideAllowedDirectories(p, effectiveAllowedDirs));
  const allInsideAllowedDirs =
    allInsideReadOnlyDirs ||
    (boundaryPaths.length === 0 && tempApprovedSensitivePaths.size > 0) ||
    (boundaryPaths.length > 0 &&
      effectiveAllowedDirs.length > 0 &&
      boundaryPaths.every((p) => isInsideAllowedDirectories(p, effectiveAllowedDirs)));

  if (hasOutsidePaths) {
    const extAction = policy.capabilities.external_directory || "ask";
    if (extAction === "deny") {
      return {
        action: "deny",
        capability: "external_directory",
        reason: "目标路径不在已授权目录白名单内（external_directory = deny）",
        grantKey: `${input.source}:external_directory`,
        targetPaths,
      };
    }
    if (extAction === "ask") {
      return {
        action: "ask",
        capability: "external_directory",
        reason: "目标路径不在已授权目录白名单内，需要人工确认",
        grantKey,
        targetPaths,
      };
    }
  }

  // 7. Command rules (OpenCode Last-Match-Wins for non-chaining commands)
  if (capability === "bash" && normalizedCmd && policy.approvalPolicy === "auto-safe") {
    let matchedRule: CommandRule | null = null;
    for (const rule of policy.commandRules) {
      if (matchesCommandRule(normalizedCmd, rule.pattern)) {
        matchedRule = rule;
      }
    }
    if (matchedRule) {
      if (matchedRule.action === "allow") {
        if (!hasShellMutationOrChaining(normalizedCmd)) {
          // Safe read-only command: auto-allow if no external paths or inside allowed directories
          if (targetPaths.length === 0 || allInsideAllowedDirs || policy.allowedDirectories.length === 0) {
            return {
              action: "allow",
              capability,
              reason: matchedRule.note
                ? `命中安全命令白名单（${matchedRule.note}）`
                : `命中安全命令规则（${matchedRule.pattern}）`,
              grantKey,
              targetPaths,
            };
          }
        }
      } else {
        return {
          action: matchedRule.action,
          capability,
          reason: matchedRule.note || `命中命令策略（${matchedRule.pattern}）`,
          grantKey,
          targetPaths,
        };
      }
    }
  }

  // 7. Capability-level fallback rule (deny already handled at step 3)
  const capAction = policy.capabilities[capability] || "ask";
  if (capAction === "allow") {
    return {
      action: "allow",
      capability,
      reason: `策略允许「${capability}」类操作`,
      grantKey,
      targetPaths,
    };
  }

  return {
    action: "ask",
    capability,
    reason: `操作「${input.title}」需经您确认后执行`,
    grantKey,
    targetPaths,
  };
}
