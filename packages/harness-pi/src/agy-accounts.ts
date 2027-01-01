import { execFile, spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { findAgyCliBinary } from "./gemini-cli.js";

const execFileAsync = promisify(execFile);

export const DEFAULT_AGY_ACCOUNT_ID = "default";
const KEYCHAIN_PASSWORD_SERVICE = "tedcub.agy-account-keychain";
const SLOT_KEYCHAIN_FILENAME = "tedcub-slot.keychain-db";
const LOGIN_KEYCHAIN_ALIAS = "login.keychain-db";
const LOGIN_SESSION_TTL_MS = 10 * 60_000;
const LOGIN_URL_TIMEOUT_MS = 15_000;
const LOGIN_SUBMIT_TIMEOUT_MS = 45_000;

/**
 * Dotfiles and directories symlinked from the real user $HOME into each isolated
 * account home so shell tools, git, SSH, npm, agents, and MCP servers keep working
 * seamlessly — while `Library/Keychains` and `Library/Preferences` remain isolated.
 */
const SYMLINKED_HOME_ENTRIES = [
  ".gitconfig",
  ".git-credentials",
  ".ssh",
  ".npmrc",
  ".yarnrc",
  ".pnpm-state",
  ".agents",
  ".config",
  ".local",
  ".tedcub",
  ".gemini",
  ".zshrc",
  ".zshenv",
  ".zprofile",
  ".bashrc",
  ".bash_profile",
  ".profile",
  ".cargo",
  ".rustup",
  ".nvm",
  ".bun",
  ".cache",
  ".docker",
  ".kube",
  ".aws",
  ".gnupg",
  ".netrc",
  ".vim",
  ".vimrc",
  ".tmux.conf",
  ".python_history",
  "Desktop",
  "Documents",
  "Downloads",
  "Projects",
];

const SYMLINKED_LIBRARY_ENTRIES = ["Application Support", "Caches"];

export interface AgyQuotaBucket {
  id: string;
  name: string;
  window: "weekly" | "5h" | string;
  remainingFraction: number;
  resetTime?: string;
  description?: string;
}

export interface AgyQuotaGroup {
  name: string;
  description?: string;
  buckets: AgyQuotaBucket[];
}

export interface AgyAccountUsage {
  email?: string;
  signedIn: boolean;
  checkedAt: string;
  groups: AgyQuotaGroup[];
  error?: string;
}

export interface AgyAccountRecord {
  id: string;
  label: string;
  isBuiltIn?: boolean;
  email?: string;
  isolatedHome?: string;
  createdAt: string;
  usage?: AgyAccountUsage;
}

export interface AgyAccountPublic {
  id: string;
  label: string;
  isDefault: boolean;
  isBuiltIn: boolean;
  email?: string;
  isolatedHome?: string;
  createdAt: string;
  usage?: AgyAccountUsage;
}

export interface AgyAccountsPublicState {
  supported: boolean;
  platformReason?: string;
  activeAccountId: string;
  accounts: AgyAccountPublic[];
}

export interface AgyAccountLoginStartResult {
  sessionId: string;
  accountId: string;
  label: string;
  authUrl: string;
  status: "awaiting_code";
  createdAt: string;
}

interface PersistedAgyAccountsFile {
  version: 1;
  activeAccountId: string;
  accounts: AgyAccountRecord[];
}

interface ActiveLoginSession {
  sessionId: string;
  accountId: string;
  label: string;
  isNewSlot: boolean;
  authUrl: string;
  createdAt: number;
  child: ChildProcessWithoutNullStreams;
  stdoutBuf: string;
  stderrBuf: string;
  closed: boolean;
  exitCode: number | null;
  expireTimer: NodeJS.Timeout;
  closeWaiters: Array<(code: number | null) => void>;
}

const VALID_ACCOUNT_ID_RE = /^[a-z0-9][a-z0-9_-]{1,39}$/i;

function isDarwin(): boolean {
  return process.platform === "darwin";
}

export function isAgyMultiAccountSupported(): boolean {
  return isDarwin();
}

function getPlatformUnsupportedReason(): string | undefined {
  if (isDarwin()) return undefined;
  return "Multi-account keychain isolation is currently supported on macOS only.";
}

function defaultRealHome(): string {
  return process.env.TEDCUB_REAL_HOME?.trim() || os.homedir();
}

let configuredDataDir: string | null = null;
let configuredAccountsRoot: string | null = null;
let cachedConfig: PersistedAgyAccountsFile | null = null;
const activeLoginSessions = new Map<string, ActiveLoginSession>();
const unlockedKeychainAt = new Map<string, number>();

const KEYCHAIN_UNLOCK_CACHE_MS = 5 * 60_000;

export function configureAgyAccountsStore(opts: {
  dataDir?: string;
  accountsRoot?: string;
}): void {
  if (opts.dataDir) configuredDataDir = path.resolve(opts.dataDir);
  if (opts.accountsRoot) configuredAccountsRoot = path.resolve(opts.accountsRoot);
  cachedConfig = null;
}

function getConfigFilePath(): string {
  if (configuredDataDir) {
    return path.join(configuredDataDir, "agy-accounts.json");
  }
  return path.join(defaultRealHome(), ".tedcub", "agy-accounts.json");
}

function getAccountsRootDir(): string {
  if (configuredAccountsRoot) {
    return configuredAccountsRoot;
  }
  return path.join(defaultRealHome(), ".tedcub", "agy-accounts");
}

function makeDefaultBuiltInAccount(): AgyAccountRecord {
  return {
    id: DEFAULT_AGY_ACCOUNT_ID,
    label: "主账号",
    isBuiltIn: true,
    createdAt: new Date(0).toISOString(),
  };
}

function ensureBuiltInDefault(cfg: PersistedAgyAccountsFile): PersistedAgyAccountsFile {
  const accounts = Array.isArray(cfg.accounts) ? [...cfg.accounts] : [];
  let hasDefault = false;
  const normalized: AgyAccountRecord[] = [];
  for (const item of accounts) {
    if (!item || typeof item.id !== "string" || !item.id.trim()) continue;
    if (item.id === DEFAULT_AGY_ACCOUNT_ID) {
      hasDefault = true;
      normalized.unshift({
        ...item,
        id: DEFAULT_AGY_ACCOUNT_ID,
        label: item.label?.trim() || "主账号",
        isBuiltIn: true,
        isolatedHome: undefined,
      });
    } else if (VALID_ACCOUNT_ID_RE.test(item.id)) {
      normalized.push({
        ...item,
        isBuiltIn: false,
        label: item.label?.trim() || item.email?.split("@")[0] || item.id,
      });
    }
  }
  if (!hasDefault) {
    normalized.unshift(makeDefaultBuiltInAccount());
  }
  const activeExists = normalized.some((a) => a.id === cfg.activeAccountId);
  return {
    version: 1,
    activeAccountId: activeExists ? cfg.activeAccountId : DEFAULT_AGY_ACCOUNT_ID,
    accounts: normalized,
  };
}

function loadConfig(): PersistedAgyAccountsFile {
  if (cachedConfig) return cachedConfig;
  const filePath = getConfigFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as PersistedAgyAccountsFile;
      cachedConfig = ensureBuiltInDefault(parsed);
      return cachedConfig;
    }
  } catch {
    // Fall back to fresh default config if corrupted
  }
  cachedConfig = ensureBuiltInDefault({
    version: 1,
    activeAccountId: DEFAULT_AGY_ACCOUNT_ID,
    accounts: [makeDefaultBuiltInAccount()],
  });
  return cachedConfig;
}

function saveConfig(next: PersistedAgyAccountsFile): PersistedAgyAccountsFile {
  const normalized = ensureBuiltInDefault(next);
  cachedConfig = normalized;
  const filePath = getConfigFilePath();
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
    fs.writeFileSync(filePath, `${JSON.stringify(normalized, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600,
    });
  } catch (err) {
    console.warn("[AgyAccounts] failed to persist agy-accounts.json:", err);
  }
  return normalized;
}

export function getActiveAgyAccountId(): string {
  if (!isAgyMultiAccountSupported()) return DEFAULT_AGY_ACCOUNT_ID;
  const cfg = loadConfig();
  return cfg.activeAccountId || DEFAULT_AGY_ACCOUNT_ID;
}

export function getAgyAccountById(accountId?: string): AgyAccountRecord | undefined {
  const cfg = loadConfig();
  const target = accountId?.trim() || cfg.activeAccountId || DEFAULT_AGY_ACCOUNT_ID;
  return cfg.accounts.find((a) => a.id === target);
}

export function getAgyAccountsPublicState(): AgyAccountsPublicState {
  const cfg = loadConfig();
  const supported = isAgyMultiAccountSupported();
  return {
    supported,
    platformReason: getPlatformUnsupportedReason(),
    activeAccountId: supported ? cfg.activeAccountId : DEFAULT_AGY_ACCOUNT_ID,
    accounts: cfg.accounts.map((a) => ({
      id: a.id,
      label: a.label,
      isDefault: a.id === (supported ? cfg.activeAccountId : DEFAULT_AGY_ACCOUNT_ID),
      isBuiltIn: Boolean(a.isBuiltIn || a.id === DEFAULT_AGY_ACCOUNT_ID),
      email: a.usage?.email || a.email,
      isolatedHome: a.isolatedHome,
      createdAt: a.createdAt,
      usage: a.usage,
    })),
  };
}

export function setActiveAgyAccount(accountId: string): AgyAccountsPublicState {
  if (!isAgyMultiAccountSupported()) {
    throw new Error(getPlatformUnsupportedReason() || "Unsupported platform");
  }
  const trimmed = accountId.trim();
  const cfg = loadConfig();
  if (!cfg.accounts.some((a) => a.id === trimmed)) {
    throw new Error(`Antigravity account slot not found: ${trimmed}`);
  }
  saveConfig({
    ...cfg,
    activeAccountId: trimmed,
  });
  return getAgyAccountsPublicState();
}

export function updateAgyAccountLabel(accountId: string, label: string): AgyAccountsPublicState {
  const trimmedId = accountId.trim();
  const trimmedLabel = label.trim().slice(0, 40);
  if (!trimmedLabel) {
    throw new Error("Account label cannot be empty");
  }
  const cfg = loadConfig();
  const idx = cfg.accounts.findIndex((a) => a.id === trimmedId);
  if (idx < 0) {
    throw new Error(`Antigravity account slot not found: ${trimmedId}`);
  }
  const accounts = [...cfg.accounts];
  accounts[idx] = { ...accounts[idx], label: trimmedLabel };
  saveConfig({ ...cfg, accounts });
  return getAgyAccountsPublicState();
}

function getSlotKeychainPath(isolatedHome: string): string {
  return path.join(isolatedHome, "Library", "Keychains", SLOT_KEYCHAIN_FILENAME);
}

function getSlotKeychainAliasPath(isolatedHome: string): string {
  return path.join(isolatedHome, "Library", "Keychains", LOGIN_KEYCHAIN_ALIAS);
}

function syncSymlink(srcPath: string, dstPath: string): void {
  if (!fs.existsSync(srcPath)) return;
  try {
    const dstLstat = fs.lstatSync(dstPath);
    if (dstLstat.isSymbolicLink()) {
      const existing = fs.readlinkSync(dstPath);
      if (path.resolve(path.dirname(dstPath), existing) === path.resolve(srcPath)) {
        return;
      }
      fs.unlinkSync(dstPath);
    } else {
      // Do not overwrite user-created real files/dirs inside isolated home
      return;
    }
  } catch {
    // dst does not exist yet
  }
  try {
    fs.symlinkSync(srcPath, dstPath);
  } catch {
    // Ignore benign symlink failures (e.g. restricted dirs)
  }
}

function syncIsolatedHomeSymlinks(isolatedHome: string): void {
  const realHome = defaultRealHome();
  for (const name of SYMLINKED_HOME_ENTRIES) {
    syncSymlink(path.join(realHome, name), path.join(isolatedHome, name));
  }
  const isoLibDir = path.join(isolatedHome, "Library");
  fs.mkdirSync(isoLibDir, { recursive: true, mode: 0o700 });
  for (const name of SYMLINKED_LIBRARY_ENTRIES) {
    syncSymlink(path.join(realHome, "Library", name), path.join(isoLibDir, name));
  }
}

async function readSlotKeychainPassword(accountId: string): Promise<string | null> {
  if (!isDarwin()) return null;
  const realHome = defaultRealHome();
  try {
    const { stdout } = await execFileAsync(
      "security",
      [
        "find-generic-password",
        "-s",
        KEYCHAIN_PASSWORD_SERVICE,
        "-a",
        accountId,
        "-w",
      ],
      {
        env: { ...process.env, HOME: realHome },
        timeout: 8_000,
      },
    );
    const pw = stdout.trim();
    return pw || null;
  } catch {
    return null;
  }
}

async function storeSlotKeychainPassword(accountId: string, password: string): Promise<void> {
  if (!isDarwin()) {
    throw new Error(getPlatformUnsupportedReason() || "Unsupported platform");
  }
  const realHome = defaultRealHome();
  await execFileAsync(
    "security",
    [
      "add-generic-password",
      "-U",
      "-s",
      KEYCHAIN_PASSWORD_SERVICE,
      "-a",
      accountId,
      "-w",
      password,
    ],
    {
      env: { ...process.env, HOME: realHome },
      timeout: 8_000,
    },
  );
}

async function deleteSlotKeychainPassword(accountId: string): Promise<void> {
  if (!isDarwin()) return;
  const realHome = defaultRealHome();
  try {
    await execFileAsync(
      "security",
      [
        "delete-generic-password",
        "-s",
        KEYCHAIN_PASSWORD_SERVICE,
        "-a",
        accountId,
      ],
      {
        env: { ...process.env, HOME: realHome },
        timeout: 8_000,
      },
    );
  } catch {
    // Already removed
  }
}

async function ensureIsolatedMacAccountHome(accountId: string): Promise<string> {
  if (!isDarwin()) {
    throw new Error(getPlatformUnsupportedReason() || "Unsupported platform");
  }
  if (!VALID_ACCOUNT_ID_RE.test(accountId) || accountId === DEFAULT_AGY_ACCOUNT_ID) {
    throw new Error(`Invalid secondary account id: ${accountId}`);
  }
  const isolatedHome = path.join(getAccountsRootDir(), accountId);
  const kcDir = path.join(isolatedHome, "Library", "Keychains");
  const prefDir = path.join(isolatedHome, "Library", "Preferences");
  fs.mkdirSync(kcDir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(prefDir, { recursive: true, mode: 0o700 });

  syncIsolatedHomeSymlinks(isolatedHome);

  const realKcPath = getSlotKeychainPath(isolatedHome);
  const loginAliasPath = getSlotKeychainAliasPath(isolatedHome);
  const isoEnv = { ...process.env, HOME: isolatedHome, TEDCUB_REAL_HOME: defaultRealHome() };

  let password = await readSlotKeychainPassword(accountId);
  if (!fs.existsSync(realKcPath)) {
    password = crypto.randomBytes(24).toString("base64url");
    await storeSlotKeychainPassword(accountId, password);
    await execFileAsync("security", ["create-keychain", "-p", password, realKcPath], {
      env: isoEnv,
      timeout: 10_000,
    });
    await execFileAsync("security", ["set-keychain-settings", realKcPath], {
      env: isoEnv,
      timeout: 10_000,
    });
  } else if (!password) {
    throw new Error(
      `Missing keychain unlock entry for account slot '${accountId}'. Please remove and re-add this account.`,
    );
  }

  // Symlink login.keychain-db -> tedcub-slot.keychain-db so macOS securityd treats the
  // custom-named keychain as this isolated HOME's default login keychain without colliding
  // with the user's real login.keychain-db during unlock-keychain.
  try {
    const stat = fs.lstatSync(loginAliasPath);
    if (!stat.isSymbolicLink() || fs.readlinkSync(loginAliasPath) !== SLOT_KEYCHAIN_FILENAME) {
      fs.rmSync(loginAliasPath, { force: true });
      fs.symlinkSync(SLOT_KEYCHAIN_FILENAME, loginAliasPath);
    }
  } catch {
    fs.symlinkSync(SLOT_KEYCHAIN_FILENAME, loginAliasPath);
  }

  await execFileAsync("security", ["unlock-keychain", "-p", password, realKcPath], {
    env: isoEnv,
    timeout: 10_000,
  });
  unlockedKeychainAt.set(accountId, Date.now());
  return isolatedHome;
}

export async function ensureAgyAccountKeychainUnlocked(
  accountId: string,
  isolatedHome: string,
  force = false,
): Promise<void> {
  if (!isDarwin() || accountId === DEFAULT_AGY_ACCOUNT_ID) return;
  const last = unlockedKeychainAt.get(accountId) || 0;
  if (!force && Date.now() - last < KEYCHAIN_UNLOCK_CACHE_MS) return;

  const password = await readSlotKeychainPassword(accountId);
  if (!password) {
    throw new Error(`Missing keychain unlock entry for Antigravity account '${accountId}'`);
  }
  const realKcPath = getSlotKeychainPath(isolatedHome);
  if (!fs.existsSync(realKcPath)) {
    throw new Error(`Isolated keychain missing for Antigravity account '${accountId}'`);
  }
  await execFileAsync("security", ["unlock-keychain", "-p", password, realKcPath], {
    env: { ...process.env, HOME: isolatedHome, TEDCUB_REAL_HOME: defaultRealHome() },
    timeout: 10_000,
  });
  unlockedKeychainAt.set(accountId, Date.now());
}

/**
 * Resolves the child-process environment for a given Antigravity account slot.
 * For `default` (or unsupported platforms), returns `baseEnv` untouched.
 */
export async function resolveAgyAccountEnv(
  accountId?: string,
  baseEnv: NodeJS.ProcessEnv = process.env,
): Promise<{ env: NodeJS.ProcessEnv; accountId: string; isolatedHome?: string }> {
  const effectiveId =
    isAgyMultiAccountSupported() && accountId?.trim()
      ? accountId.trim()
      : getActiveAgyAccountId();

  if (!isAgyMultiAccountSupported() || effectiveId === DEFAULT_AGY_ACCOUNT_ID) {
    const cleanEnv: NodeJS.ProcessEnv = { ...baseEnv, HOME: defaultRealHome() };
    delete cleanEnv.TEDCUB_AGY_ACCOUNT_ID;
    return { env: cleanEnv, accountId: DEFAULT_AGY_ACCOUNT_ID };
  }

  const record = getAgyAccountById(effectiveId);
  if (!record || !record.isolatedHome || !fs.existsSync(record.isolatedHome)) {
    return { env: { ...baseEnv }, accountId: DEFAULT_AGY_ACCOUNT_ID };
  }

  syncIsolatedHomeSymlinks(record.isolatedHome);
  await ensureAgyAccountKeychainUnlocked(record.id, record.isolatedHome);
  return {
    accountId: record.id,
    isolatedHome: record.isolatedHome,
    env: {
      ...baseEnv,
      HOME: record.isolatedHome,
      TEDCUB_REAL_HOME: defaultRealHome(),
      TEDCUB_AGY_ACCOUNT_ID: record.id,
    },
  };
}

function parseSignedInEmail(output: string): string | undefined {
  const m = output.match(/signed in as\s+([^\s()]+@[^\s()]+)/i);
  return m?.[1]?.trim() || undefined;
}

export function parseAgyUsageJson(rawStdout: string): AgyQuotaGroup[] {
  const trimmed = rawStdout.trim();
  if (!trimmed) return [];
  const start = trimmed.indexOf("{");
  const jsonText = start >= 0 ? trimmed.slice(start) : trimmed;
  const parsed = JSON.parse(jsonText) as {
    command?: {
      data?: {
        groups?: Array<{
          name?: string;
          description?: string;
          buckets?: Array<{
            id?: string;
            name?: string;
            window?: string;
            remaining_fraction?: number;
            reset_time?: string;
            description?: string;
          }>;
        }>;
      };
    };
  };
  const groups = parsed?.command?.data?.groups;
  if (!Array.isArray(groups)) return [];
  return groups
    .map((g) => ({
      name: String(g.name || "").trim(),
      description: g.description ? String(g.description) : undefined,
      buckets: Array.isArray(g.buckets)
        ? g.buckets.map((b) => ({
            id: String(b.id || ""),
            name: String(b.name || ""),
            window: String(b.window || ""),
            remainingFraction:
              typeof b.remaining_fraction === "number" && Number.isFinite(b.remaining_fraction)
                ? Math.max(0, Math.min(1, b.remaining_fraction))
                : 0,
            resetTime: b.reset_time ? String(b.reset_time) : undefined,
            description: b.description ? String(b.description) : undefined,
          }))
        : [],
    }))
    .filter((g) => g.name && g.buckets.length > 0);
}

async function probeAccountWithEnv(
  bin: string,
  env: NodeJS.ProcessEnv,
): Promise<AgyAccountUsage> {
  const checkedAt = new Date().toISOString();
  let email: string | undefined;
  let signedIn = false;
  let groups: AgyQuotaGroup[] = [];
  let error: string | undefined;

  try {
    const { stdout, stderr } = await execFileAsync(bin, ["login", "--status"], {
      env: { ...env, NO_COLOR: "1" },
      timeout: 15_000,
    });
    const combined = `${stdout || ""}\n${stderr || ""}`;
    email = parseSignedInEmail(combined);
    signedIn = /signed in/i.test(combined);
  } catch (err: any) {
    const combined = `${err?.stdout || ""}\n${err?.stderr || ""}\n${err?.message || ""}`;
    if (/not signed in/i.test(combined)) {
      return {
        signedIn: false,
        checkedAt,
        groups: [],
        error: "Not signed in",
      };
    }
    error = combined.trim().slice(0, 200);
  }

  try {
    const { stdout } = await execFileAsync(bin, ["usage", "--json"], {
      env: { ...env, NO_COLOR: "1" },
      timeout: 20_000,
    });
    groups = parseAgyUsageJson(stdout);
    if (groups.length > 0) signedIn = true;
  } catch (err: any) {
    const msg = String(err?.stderr || err?.message || err || "").trim();
    if (/not signed in/i.test(msg)) {
      signedIn = false;
      error = "Not signed in";
    } else if (!error && msg) {
      error = msg.slice(0, 200);
    }
  }

  return {
    email,
    signedIn,
    checkedAt,
    groups,
    ...(error ? { error } : {}),
  };
}

export async function refreshAgyAccountUsage(
  accountId?: string,
  bin = findAgyCliBinary(),
): Promise<AgyAccountsPublicState> {
  const cfg = loadConfig();
  const targets = accountId?.trim()
    ? cfg.accounts.filter((a) => a.id === accountId.trim())
    : cfg.accounts;

  if (targets.length === 0) {
    throw new Error(`Antigravity account slot not found: ${accountId}`);
  }

  const results = await Promise.all(
    targets.map(async (acct) => {
      try {
        const resolved =
          acct.id === DEFAULT_AGY_ACCOUNT_ID || !acct.isolatedHome
            ? (() => {
                const cleanEnv: NodeJS.ProcessEnv = { ...process.env, HOME: defaultRealHome() };
                delete cleanEnv.TEDCUB_AGY_ACCOUNT_ID;
                return { env: cleanEnv };
              })()
            : await (async () => {
                syncIsolatedHomeSymlinks(acct.isolatedHome!);
                await ensureAgyAccountKeychainUnlocked(acct.id, acct.isolatedHome!, true);
                return {
                  env: {
                    ...process.env,
                    HOME: acct.isolatedHome!,
                    TEDCUB_REAL_HOME: defaultRealHome(),
                  },
                };
              })();
        const usage = await probeAccountWithEnv(bin, resolved.env);
        return { id: acct.id, usage };
      } catch (err: any) {
        return {
          id: acct.id,
          usage: {
            signedIn: false,
            checkedAt: new Date().toISOString(),
            groups: [],
            error: String(err?.message || err).slice(0, 200),
          } satisfies AgyAccountUsage,
        };
      }
    }),
  );

  const byId = new Map(results.map((r) => [r.id, r.usage]));
  const latest = loadConfig();
  saveConfig({
    ...latest,
    accounts: latest.accounts.map((a) => {
      const usage = byId.get(a.id);
      if (!usage) return a;
      return {
        ...a,
        email: usage.email || a.email,
        usage,
      };
    }),
  });
  return getAgyAccountsPublicState();
}

function cleanupLoginSession(sessionId: string, killChild = false): void {
  const session = activeLoginSessions.get(sessionId);
  if (!session) return;
  clearTimeout(session.expireTimer);
  activeLoginSessions.delete(sessionId);
  if (killChild && !session.closed && !session.child.killed) {
    try {
      session.child.kill("SIGTERM");
    } catch {
      // ignore
    }
  }
}

export function disposePendingAgyAccountLogins(): void {
  for (const id of Array.from(activeLoginSessions.keys())) {
    cleanupLoginSession(id, true);
  }
}

function removeSlotDirectorySafely(isolatedHome: string): void {
  const root = path.resolve(getAccountsRootDir());
  const resolved = path.resolve(isolatedHome);
  if (!resolved.startsWith(`${root}${path.sep}`)) return;
  if (!fs.existsSync(resolved)) return;
  // Unlink top-level and Library symlinks first so rmSync never traverses external dirs
  try {
    for (const entry of fs.readdirSync(resolved)) {
      const full = path.join(resolved, entry);
      const st = fs.lstatSync(full);
      if (st.isSymbolicLink()) fs.unlinkSync(full);
    }
    const libDir = path.join(resolved, "Library");
    if (fs.existsSync(libDir)) {
      for (const entry of fs.readdirSync(libDir)) {
        const full = path.join(libDir, entry);
        const st = fs.lstatSync(full);
        if (st.isSymbolicLink()) fs.unlinkSync(full);
      }
    }
  } catch {
    // Best effort
  }
  fs.rmSync(resolved, { recursive: true, force: true });
}

export async function removeAgyAccount(
  accountId: string,
  onBeforeRemove?: (accountId: string) => void,
): Promise<AgyAccountsPublicState> {
  const trimmed = accountId.trim();
  if (trimmed === DEFAULT_AGY_ACCOUNT_ID) {
    throw new Error("Built-in default account cannot be removed");
  }
  const cfg = loadConfig();
  const target = cfg.accounts.find((a) => a.id === trimmed);
  if (!target) {
    throw new Error(`Antigravity account slot not found: ${trimmed}`);
  }

  for (const session of Array.from(activeLoginSessions.values())) {
    if (session.accountId === trimmed) {
      cleanupLoginSession(session.sessionId, true);
    }
  }

  onBeforeRemove?.(trimmed);
  unlockedKeychainAt.delete(trimmed);

  await deleteSlotKeychainPassword(trimmed);
  if (target.isolatedHome) {
    removeSlotDirectorySafely(target.isolatedHome);
  }

  const nextAccounts = cfg.accounts.filter((a) => a.id !== trimmed);
  saveConfig({
    ...cfg,
    activeAccountId:
      cfg.activeAccountId === trimmed ? DEFAULT_AGY_ACCOUNT_ID : cfg.activeAccountId,
    accounts: nextAccounts,
  });
  return getAgyAccountsPublicState();
}

export async function startAgyAccountLogin(opts?: {
  label?: string;
  accountId?: string;
  bin?: string;
}): Promise<AgyAccountLoginStartResult> {
  if (!isAgyMultiAccountSupported()) {
    throw new Error(getPlatformUnsupportedReason() || "Unsupported platform");
  }

  const bin = opts?.bin || findAgyCliBinary();
  const cfg = loadConfig();
  let accountId = opts?.accountId?.trim() || "";
  let isNewSlot = false;
  let label = opts?.label?.trim() || "";

  if (accountId) {
    if (accountId === DEFAULT_AGY_ACCOUNT_ID) {
      throw new Error("Please manage the built-in primary account directly via `agy login`.");
    }
    const existing = cfg.accounts.find((a) => a.id === accountId);
    if (!existing) {
      throw new Error(`Antigravity account slot not found: ${accountId}`);
    }
    label = label || existing.label;
  } else {
    isNewSlot = true;
    const suffix = crypto.randomBytes(3).toString("hex");
    accountId = `acct_${suffix}`;
    const secondaryCount = cfg.accounts.filter((a) => a.id !== DEFAULT_AGY_ACCOUNT_ID).length;
    label = label || `副账号 ${secondaryCount + 1}`;
  }

  // Cancel any stale login session targeting the same slot
  for (const s of Array.from(activeLoginSessions.values())) {
    if (s.accountId === accountId) {
      cleanupLoginSession(s.sessionId, true);
    }
  }

  const isolatedHome = await ensureIsolatedMacAccountHome(accountId);
  const isoEnv: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: isolatedHome,
    TEDCUB_REAL_HOME: defaultRealHome(),
    NO_COLOR: "1",
  };

  const child = spawn(bin, ["login", "--no-browser"], {
    cwd: defaultRealHome(),
    env: isoEnv,
    stdio: ["pipe", "pipe", "pipe"],
  });

  const sessionId = `agylogin_${crypto.randomBytes(6).toString("hex")}`;
  const expireTimer = setTimeout(() => {
    const s = activeLoginSessions.get(sessionId);
    if (!s) return;
    const shouldCleanupNew = s.isNewSlot;
    cleanupLoginSession(sessionId, true);
    if (shouldCleanupNew) {
      void deleteSlotKeychainPassword(s.accountId).then(() =>
        removeSlotDirectorySafely(isolatedHome),
      );
    }
  }, LOGIN_SESSION_TTL_MS);
  expireTimer.unref();

  const session: ActiveLoginSession = {
    sessionId,
    accountId,
    label,
    isNewSlot,
    authUrl: "",
    createdAt: Date.now(),
    child,
    stdoutBuf: "",
    stderrBuf: "",
    closed: false,
    exitCode: null,
    expireTimer,
    closeWaiters: [],
  };
  activeLoginSessions.set(sessionId, session);

  child.stdin.on("error", () => {});

  const authUrl = await new Promise<string>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanupLoginSession(sessionId, true);
      if (isNewSlot) {
        void deleteSlotKeychainPassword(accountId).then(() =>
          removeSlotDirectorySafely(isolatedHome),
        );
      }
      reject(
        new Error(
          `Timed out waiting for Google OAuth URL from \`agy login --no-browser\`. ${session.stderrBuf.trim().slice(-200)}`.trim(),
        ),
      );
    }, LOGIN_URL_TIMEOUT_MS);

    const inspect = () => {
      if (settled) return;
      const combined = `${session.stdoutBuf}\n${session.stderrBuf}`;
      const match = combined.match(/https:\/\/accounts\.google\.com\/o\/oauth2\/auth[^\s"'<>]+/);
      if (match?.[0]) {
        settled = true;
        clearTimeout(timer);
        session.authUrl = match[0];
        resolve(match[0]);
      }
    };

    child.stdout.on("data", (buf: Buffer) => {
      session.stdoutBuf += buf.toString("utf8");
      inspect();
    });
    child.stderr.on("data", (buf: Buffer) => {
      session.stderrBuf += buf.toString("utf8");
      inspect();
    });
    child.on("error", (err) => {
      session.closed = true;
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        cleanupLoginSession(sessionId, false);
        reject(new Error(`Failed to start \`agy login --no-browser\`: ${err.message}`));
      }
    });
    child.on("close", (code) => {
      session.closed = true;
      session.exitCode = code;
      for (const w of session.closeWaiters.splice(0)) w(code);
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        cleanupLoginSession(sessionId, false);
        const detail = `${session.stderrBuf}\n${session.stdoutBuf}`.trim().slice(-240);
        reject(new Error(`\`agy login --no-browser\` exited (${code}) before URL: ${detail}`));
      }
    });
  });

  return {
    sessionId,
    accountId,
    label,
    authUrl,
    status: "awaiting_code",
    createdAt: new Date(session.createdAt).toISOString(),
  };
}

export async function submitAgyAccountLoginCode(
  sessionId: string,
  codeOrUrl: string,
  bin = findAgyCliBinary(),
): Promise<{
  ok: true;
  accountId: string;
  email?: string;
  duplicateOf?: Array<{ id: string; label: string }>;
  state: AgyAccountsPublicState;
}> {
  const session = activeLoginSessions.get(sessionId);
  if (!session) {
    throw new Error("Login session expired or not found. Please start a new login.");
  }
  const trimmed = codeOrUrl.trim();
  if (!trimmed) {
    throw new Error("Authorization code or callback URL cannot be empty.");
  }
  if (session.closed) {
    cleanupLoginSession(sessionId, false);
    throw new Error("Login process already exited. Please start again.");
  }

  const isolatedHome = path.join(getAccountsRootDir(), session.accountId);
  const { accountId, label, isNewSlot } = session;

  const waitForExit = new Promise<number | null>((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanupLoginSession(sessionId, true);
      reject(new Error("Timed out verifying Google authorization code."));
    }, LOGIN_SUBMIT_TIMEOUT_MS);
    session.closeWaiters.push((code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });

  session.child.stdin.write(`${trimmed}\n`);
  session.child.stdin.end();

  const exitCode = await waitForExit;
  const stderrText = session.stderrBuf.trim();
  const stdoutText = session.stdoutBuf.trim();
  // Prefer stderr (where `agy` reports real OAuth / account-validation errors) and keep enough
  // length so Google `v3/signin/continue` verification URLs are never truncated.
  const rawError = (stderrText || stdoutText).slice(-1600);
  cleanupLoginSession(sessionId, false);

  if (exitCode !== 0) {
    if (isNewSlot) {
      await deleteSlotKeychainPassword(accountId);
      removeSlotDirectorySafely(isolatedHome);
    }
    const verifyUrlMatch = rawError.match(/https:\/\/accounts\.google\.com\/[^\s)"'<>]+/i);
    const err = new Error(
      `Sign-in failed (exit ${exitCode}): ${rawError || "Invalid authorization code"}`,
    ) as Error & { verifyUrl?: string };
    if (verifyUrlMatch?.[0]) {
      err.verifyUrl = verifyUrlMatch[0];
    }
    throw err;
  }

  await ensureAgyAccountKeychainUnlocked(accountId, isolatedHome, true);
  const usage = await probeAccountWithEnv(bin, {
    ...process.env,
    HOME: isolatedHome,
    TEDCUB_REAL_HOME: defaultRealHome(),
  });

  if (!usage.signedIn) {
    if (isNewSlot) {
      await deleteSlotKeychainPassword(accountId);
      removeSlotDirectorySafely(isolatedHome);
    }
    throw new Error(usage.error || "Authorization completed, but account status is still signed out.");
  }

  const cfg = loadConfig();
  const idx = cfg.accounts.findIndex((a) => a.id === accountId);
  const resolvedLabel =
    label || usage.email?.split("@")[0] || `副账号 ${cfg.accounts.length}`;
  const updatedRecord: AgyAccountRecord = {
    id: accountId,
    label: resolvedLabel,
    isBuiltIn: false,
    email: usage.email,
    isolatedHome,
    createdAt: idx >= 0 ? cfg.accounts[idx].createdAt : new Date().toISOString(),
    usage,
  };
  const nextAccounts = [...cfg.accounts];
  if (idx >= 0) {
    nextAccounts[idx] = updatedRecord;
  } else {
    nextAccounts.push(updatedRecord);
  }
  saveConfig({ ...cfg, accounts: nextAccounts });

  const normalizedEmail = usage.email?.trim().toLowerCase();
  const duplicateOf = normalizedEmail
    ? nextAccounts
        .filter((a) => {
          if (a.id === accountId) return false;
          const otherEmail = (a.usage?.email || a.email || "").trim().toLowerCase();
          return Boolean(otherEmail && otherEmail === normalizedEmail);
        })
        .map((a) => ({ id: a.id, label: a.label }))
    : [];

  return {
    ok: true,
    accountId,
    email: usage.email,
    ...(duplicateOf.length > 0 ? { duplicateOf } : {}),
    state: getAgyAccountsPublicState(),
  };
}

export function cancelAgyAccountLogin(sessionId: string): { cancelled: boolean } {
  const session = activeLoginSessions.get(sessionId);
  if (!session) return { cancelled: false };
  const shouldCleanupNew = session.isNewSlot;
  const { accountId } = session;
  const isolatedHome = path.join(getAccountsRootDir(), accountId);
  cleanupLoginSession(sessionId, true);
  if (shouldCleanupNew) {
    void deleteSlotKeychainPassword(accountId).then(() =>
      removeSlotDirectorySafely(isolatedHome),
    );
  }
  return { cancelled: true };
}
