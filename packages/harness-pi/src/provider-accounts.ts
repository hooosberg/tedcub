import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { findExecutableInPath } from "./external-cli.js";
import { resolvePlatformSpawn } from "./process-guard.js";

const execFileAsync = promisify(execFile);

export const DEFAULT_PROVIDER_ACCOUNT_ID = "default";

export type CliMultiAccountProviderId = "claude-cli" | "codex-cli" | "opencode-cli";
export type ApiMultiAccountProviderId = "gemini-robotics" | "openai-compatible";
export type MultiAccountProviderId = CliMultiAccountProviderId | ApiMultiAccountProviderId;

export const CLI_MULTI_ACCOUNT_PROVIDERS: readonly CliMultiAccountProviderId[] = [
  "claude-cli",
  "codex-cli",
  "opencode-cli",
];

export const API_MULTI_ACCOUNT_PROVIDERS: readonly ApiMultiAccountProviderId[] = [
  "gemini-robotics",
  "openai-compatible",
];

export const ALL_MULTI_ACCOUNT_PROVIDERS: readonly MultiAccountProviderId[] = [
  ...CLI_MULTI_ACCOUNT_PROVIDERS,
  ...API_MULTI_ACCOUNT_PROVIDERS,
];

const VALID_ACCOUNT_ID_RE = /^[a-z0-9][a-z0-9_-]{1,39}$/i;
const DEFAULT_GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

/** Minimal dotfiles symlinked into isolated OpenCode HOME slots so dev tools keep working. */
const OPENCODE_SYMLINK_ENTRIES = [
  ".gitconfig",
  ".git-credentials",
  ".ssh",
  ".npmrc",
  ".yarnrc",
  ".tedcub",
  ".zshrc",
  ".bashrc",
  "Desktop",
  "Documents",
  "Downloads",
  "Projects",
];

export function isCliMultiAccountProvider(id: string): id is CliMultiAccountProviderId {
  return (CLI_MULTI_ACCOUNT_PROVIDERS as readonly string[]).includes(id);
}

export function isApiMultiAccountProvider(id: string): id is ApiMultiAccountProviderId {
  return (API_MULTI_ACCOUNT_PROVIDERS as readonly string[]).includes(id);
}

export function isMultiAccountProvider(id: string): id is MultiAccountProviderId {
  return isCliMultiAccountProvider(id) || isApiMultiAccountProvider(id);
}

export interface ProviderAccountUsage {
  signedIn: boolean;
  checkedAt: string;
  email?: string;
  accountId?: string;
  authMethod?: string;
  /** Non-secret human-readable identity (email / masked key / provider label). */
  identityDisplay?: string;
  /** Canonical lowercase deduplication key (email, accountId, or SHA-256 fingerprint). */
  identityKey?: string;
  error?: string;
}

interface StoredProviderAccountRecord {
  id: string;
  label: string;
  isBuiltIn?: boolean;
  createdAt: string;
  // CLI slots
  isolatedDir?: string;
  // API key profiles (never exposed raw in public state)
  baseUrl?: string;
  apiKey?: string;
  defaultModel?: string;
  models?: string[];
  // Cached probe / derived identity
  usage?: ProviderAccountUsage;
}

interface StoredProviderBucket {
  activeAccountId: string;
  accounts: StoredProviderAccountRecord[];
}

interface PersistedProviderAccountsFile {
  version: 1;
  providers: Partial<Record<MultiAccountProviderId, StoredProviderBucket>>;
}

export interface ProviderAccountPublic {
  id: string;
  label: string;
  isDefault: boolean;
  isBuiltIn: boolean;
  kind: "cli" | "api";
  createdAt: string;
  // CLI metadata
  isolatedDir?: string;
  loginCommand?: string;
  // API metadata (sanitized)
  baseUrl?: string;
  hasApiKey?: boolean;
  maskedKey?: string;
  defaultModel?: string;
  models?: string[];
  // Shared identity & dedup fields
  email?: string;
  identityDisplay?: string;
  identityKey?: string;
  usage?: ProviderAccountUsage;
}

export interface ProviderAccountsPublicState {
  provider: MultiAccountProviderId;
  kind: "cli" | "api";
  activeAccountId: string;
  accounts: ProviderAccountPublic[];
}

function defaultRealHome(): string {
  return process.env.TEDCUB_REAL_HOME?.trim() || os.homedir();
}

let configuredDataDir: string | null = null;
let configuredAccountsRoot: string | null = null;
let cachedFile: PersistedProviderAccountsFile | null = null;

export function configureProviderAccountsStore(opts: {
  dataDir?: string;
  accountsRoot?: string;
}): void {
  if (opts.dataDir) configuredDataDir = path.resolve(opts.dataDir);
  if (opts.accountsRoot) configuredAccountsRoot = path.resolve(opts.accountsRoot);
  cachedFile = null;
}

function getConfigFilePath(): string {
  if (configuredDataDir) {
    return path.join(configuredDataDir, "provider-accounts.json");
  }
  return path.join(defaultRealHome(), ".tedcub", "provider-accounts.json");
}

function getAccountsRootDir(): string {
  if (configuredAccountsRoot) {
    return configuredAccountsRoot;
  }
  if (configuredDataDir) {
    return path.join(configuredDataDir, "provider-accounts");
  }
  return path.join(defaultRealHome(), ".tedcub", "provider-accounts");
}

export function maskApiKey(rawKey?: string): string | undefined {
  const k = (rawKey || "").trim();
  if (!k) return undefined;
  if (k === "local-no-key") return "local (no key)";
  if (k.length <= 6) return `***${k.slice(-2)}`;
  const dashIdx = k.indexOf("-");
  const prefix = dashIdx > 0 && dashIdx <= 6 ? k.slice(0, dashIdx + 1) : k.slice(0, 4);
  const suffix = k.slice(-4);
  return `${prefix}…${suffix}`;
}

export function normalizeEndpointUrl(baseUrl?: string, fallback = ""): string {
  const raw = (baseUrl || "").trim() || fallback;
  return raw.replace(/\/+$/, "").toLowerCase();
}

export function computeApiKeyFingerprint(
  provider: ApiMultiAccountProviderId,
  apiKey?: string,
  baseUrl?: string,
): string | undefined {
  const k = (apiKey || "").trim();
  if (!k) return undefined;
  const normBase =
    provider === "gemini-robotics"
      ? normalizeEndpointUrl(baseUrl, DEFAULT_GEMINI_BASE)
      : normalizeEndpointUrl(baseUrl);
  const digest = crypto
    .createHash("sha256")
    .update(`${provider}|${normBase}|${k}`)
    .digest("hex")
    .slice(0, 12);
  return `key:${digest}`;
}

function hashShort(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 12);
}

function makeDefaultRecord(provider: MultiAccountProviderId): StoredProviderAccountRecord {
  return {
    id: DEFAULT_PROVIDER_ACCOUNT_ID,
    label: isApiMultiAccountProvider(provider) ? "默认密钥" : "主账号",
    isBuiltIn: true,
    createdAt: new Date(0).toISOString(),
  };
}

function normalizeBucket(
  provider: MultiAccountProviderId,
  raw?: StoredProviderBucket,
): StoredProviderBucket {
  const list = Array.isArray(raw?.accounts) ? [...raw.accounts] : [];
  let hasDefault = false;
  const normalized: StoredProviderAccountRecord[] = [];
  for (const item of list) {
    if (!item || typeof item.id !== "string" || !item.id.trim()) continue;
    if (item.id === DEFAULT_PROVIDER_ACCOUNT_ID) {
      hasDefault = true;
      normalized.unshift({
        ...item,
        id: DEFAULT_PROVIDER_ACCOUNT_ID,
        label: item.label?.trim() || (isApiMultiAccountProvider(provider) ? "默认密钥" : "主账号"),
        isBuiltIn: true,
        isolatedDir: undefined,
      });
    } else if (VALID_ACCOUNT_ID_RE.test(item.id)) {
      normalized.push({
        ...item,
        isBuiltIn: false,
        label: item.label?.trim() || item.id,
      });
    }
  }
  if (!hasDefault) {
    normalized.unshift(makeDefaultRecord(provider));
  }
  const activeExists = normalized.some((a) => a.id === raw?.activeAccountId);
  return {
    activeAccountId: activeExists && raw?.activeAccountId ? raw.activeAccountId : DEFAULT_PROVIDER_ACCOUNT_ID,
    accounts: normalized,
  };
}

function loadStore(): PersistedProviderAccountsFile {
  if (cachedFile) return cachedFile;
  const filePath = getConfigFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as PersistedProviderAccountsFile;
      cachedFile = {
        version: 1,
        providers: parsed?.providers && typeof parsed.providers === "object" ? parsed.providers : {},
      };
      return cachedFile;
    }
  } catch {
    // Fall back to empty store if corrupted
  }
  cachedFile = { version: 1, providers: {} };
  return cachedFile;
}

function saveStore(next: PersistedProviderAccountsFile): void {
  cachedFile = next;
  const filePath = getConfigFilePath();
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
    fs.writeFileSync(filePath, `${JSON.stringify(next, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600,
    });
  } catch (err) {
    console.warn("[ProviderAccounts] failed to persist provider-accounts.json:", err);
  }
}

function getBucket(provider: MultiAccountProviderId): StoredProviderBucket {
  const store = loadStore();
  return normalizeBucket(provider, store.providers[provider]);
}

function setBucket(provider: MultiAccountProviderId, bucket: StoredProviderBucket): StoredProviderBucket {
  const store = loadStore();
  const normalized = normalizeBucket(provider, bucket);
  store.providers[provider] = normalized;
  saveStore(store);
  return normalized;
}

function quoteShellValue(value: string): string {
  if (process.platform === "win32") {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function buildCliLoginCommand(
  provider: CliMultiAccountProviderId,
  isolatedDir?: string,
): string {
  if (provider === "claude-cli") {
    return isolatedDir
      ? process.platform === "win32"
        ? `set CLAUDE_CONFIG_DIR=${quoteShellValue(isolatedDir)} && claude login`
        : `CLAUDE_CONFIG_DIR=${quoteShellValue(isolatedDir)} claude login`
      : "claude login";
  }
  if (provider === "codex-cli") {
    return isolatedDir
      ? process.platform === "win32"
        ? `set CODEX_HOME=${quoteShellValue(isolatedDir)} && codex login`
        : `CODEX_HOME=${quoteShellValue(isolatedDir)} codex login`
      : "codex login";
  }
  // opencode-cli
  return isolatedDir
    ? process.platform === "win32"
      ? `set HOME=${quoteShellValue(isolatedDir)} && opencode --standalone auth login`
      : `HOME=${quoteShellValue(isolatedDir)} opencode --standalone auth login`
    : "opencode auth login";
}

function toPublicAccount(
  provider: MultiAccountProviderId,
  record: StoredProviderAccountRecord,
  activeAccountId: string,
): ProviderAccountPublic {
  const isApi = isApiMultiAccountProvider(provider);
  const maskedKey = isApi ? maskApiKey(record.apiKey) : undefined;
  const fingerprint = isApi
    ? computeApiKeyFingerprint(provider, record.apiKey, record.baseUrl)
    : undefined;
  const identityKey = isApi
    ? fingerprint
    : record.usage?.identityKey || record.usage?.email?.trim().toLowerCase() || undefined;
  const identityDisplay = isApi
    ? maskedKey
    : record.usage?.identityDisplay || record.usage?.email || record.usage?.accountId || undefined;

  return {
    id: record.id,
    label: record.label,
    isDefault: record.id === activeAccountId,
    isBuiltIn: Boolean(record.isBuiltIn || record.id === DEFAULT_PROVIDER_ACCOUNT_ID),
    kind: isApi ? "api" : "cli",
    createdAt: record.createdAt,
    ...(isApi
      ? {
          baseUrl:
            record.baseUrl ||
            (provider === "gemini-robotics" ? DEFAULT_GEMINI_BASE : undefined),
          hasApiKey: Boolean(record.apiKey?.trim()),
          maskedKey,
          defaultModel: record.defaultModel,
          models: record.models,
        }
      : {
          isolatedDir: record.isolatedDir,
          loginCommand: buildCliLoginCommand(provider, record.isolatedDir),
        }),
    email: record.usage?.email,
    identityDisplay,
    identityKey,
    usage: isApi
      ? {
          signedIn: Boolean(record.apiKey?.trim() || (provider === "openai-compatible" && record.baseUrl)),
          checkedAt: record.usage?.checkedAt || record.createdAt,
          identityDisplay,
          identityKey,
        }
      : record.usage,
  };
}

export function getActiveProviderAccountId(provider: MultiAccountProviderId): string {
  return getBucket(provider).activeAccountId || DEFAULT_PROVIDER_ACCOUNT_ID;
}

export function getProviderAccountsPublicState(
  provider: MultiAccountProviderId,
): ProviderAccountsPublicState {
  const bucket = getBucket(provider);
  return {
    provider,
    kind: isApiMultiAccountProvider(provider) ? "api" : "cli",
    activeAccountId: bucket.activeAccountId,
    accounts: bucket.accounts.map((a) => toPublicAccount(provider, a, bucket.activeAccountId)),
  };
}

export function getAllProviderAccountsPublicStates(): Record<
  MultiAccountProviderId,
  ProviderAccountsPublicState
> {
  return {
    "claude-cli": getProviderAccountsPublicState("claude-cli"),
    "codex-cli": getProviderAccountsPublicState("codex-cli"),
    "opencode-cli": getProviderAccountsPublicState("opencode-cli"),
    "gemini-robotics": getProviderAccountsPublicState("gemini-robotics"),
    "openai-compatible": getProviderAccountsPublicState("openai-compatible"),
  };
}

export function getApiAccountProfileSecret(
  provider: ApiMultiAccountProviderId,
  accountId?: string,
): {
  id: string;
  label: string;
  baseUrl?: string;
  apiKey?: string;
  defaultModel?: string;
  models?: string[];
} | null {
  const bucket = getBucket(provider);
  const targetId = accountId?.trim() || bucket.activeAccountId;
  const rec = bucket.accounts.find((a) => a.id === targetId);
  if (!rec) return null;
  return {
    id: rec.id,
    label: rec.label,
    baseUrl: rec.baseUrl,
    apiKey: rec.apiKey,
    defaultModel: rec.defaultModel,
    models: rec.models,
  };
}

function generateSlotId(prefix: string, existingIds: Set<string>): string {
  for (let i = 0; i < 8; i++) {
    const id = `${prefix}_${crypto.randomBytes(3).toString("hex")}`;
    if (!existingIds.has(id)) return id;
  }
  return `${prefix}_${Date.now().toString(36)}`;
}

function syncSymlink(srcPath: string, dstPath: string): void {
  if (!fs.existsSync(srcPath)) return;
  try {
    const st = fs.lstatSync(dstPath);
    if (st.isSymbolicLink()) {
      const target = fs.readlinkSync(dstPath);
      if (path.resolve(path.dirname(dstPath), target) === path.resolve(srcPath)) return;
      fs.unlinkSync(dstPath);
    } else {
      return;
    }
  } catch {
    // destination does not exist yet
  }
  try {
    fs.symlinkSync(srcPath, dstPath);
  } catch {
    // ignore benign symlink errors (e.g. restricted dirs on Windows)
  }
}

function ensureCliIsolatedDir(provider: CliMultiAccountProviderId, slotId: string): string {
  const dir = path.join(getAccountsRootDir(), provider, slotId);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (provider === "opencode-cli" && process.platform !== "win32") {
    const realHome = defaultRealHome();
    for (const entry of OPENCODE_SYMLINK_ENTRIES) {
      syncSymlink(path.join(realHome, entry), path.join(dir, entry));
    }
    const realOcCfg = path.join(realHome, ".config", "opencode", "opencode.json");
    if (fs.existsSync(realOcCfg)) {
      const isoOcCfgDir = path.join(dir, ".config", "opencode");
      fs.mkdirSync(isoOcCfgDir, { recursive: true, mode: 0o700 });
      syncSymlink(realOcCfg, path.join(isoOcCfgDir, "opencode.json"));
    }
  }
  return dir;
}

export function addCliAccountSlot(
  provider: CliMultiAccountProviderId,
  label?: string,
): { state: ProviderAccountsPublicState; account: ProviderAccountPublic } {
  const bucket = getBucket(provider);
  const existingIds = new Set(bucket.accounts.map((a) => a.id));
  const id = generateSlotId("acct", existingIds);
  const isolatedDir = ensureCliIsolatedDir(provider, id);
  const rec: StoredProviderAccountRecord = {
    id,
    label: label?.trim().slice(0, 40) || `副账号 ${bucket.accounts.length + 1}`,
    isBuiltIn: false,
    isolatedDir,
    createdAt: new Date().toISOString(),
    usage: {
      signedIn: false,
      checkedAt: new Date().toISOString(),
      error: "Not signed in",
    },
  };
  const saved = setBucket(provider, {
    ...bucket,
    accounts: [...bucket.accounts, rec],
  });
  const state = getProviderAccountsPublicState(provider);
  const account =
    state.accounts.find((a) => a.id === id) || toPublicAccount(provider, rec, saved.activeAccountId);
  return { state, account };
}

export function upsertApiAccountProfile(
  provider: ApiMultiAccountProviderId,
  input: {
    id?: string;
    label?: string;
    baseUrl?: string;
    apiKey?: string;
    defaultModel?: string;
    models?: string[];
    setActive?: boolean;
  },
): {
  state: ProviderAccountsPublicState;
  account: ProviderAccountPublic;
  duplicateOf: Array<{ id: string; label: string }>;
} {
  const bucket = getBucket(provider);
  const targetId = input.id?.trim();
  const existingIdx = targetId ? bucket.accounts.findIndex((a) => a.id === targetId) : -1;
  const nowIso = new Date().toISOString();

  let recId: string;
  const nextAccounts = [...bucket.accounts];

  if (existingIdx >= 0) {
    const prev = nextAccounts[existingIdx];
    recId = prev.id;
    const nextApiKey =
      input.apiKey !== undefined && input.apiKey.trim() !== ""
        ? input.apiKey.trim()
        : prev.apiKey;
    const nextBaseUrl =
      input.baseUrl !== undefined ? input.baseUrl.trim() : prev.baseUrl;
    nextAccounts[existingIdx] = {
      ...prev,
      label: input.label?.trim().slice(0, 40) || prev.label,
      baseUrl: nextBaseUrl,
      apiKey: nextApiKey,
      ...(input.defaultModel !== undefined ? { defaultModel: input.defaultModel.trim() || undefined } : {}),
      ...(input.models !== undefined ? { models: input.models } : {}),
      usage: {
        signedIn: Boolean(nextApiKey),
        checkedAt: nowIso,
      },
    };
  } else {
    const existingIds = new Set(bucket.accounts.map((a) => a.id));
    recId = generateSlotId("key", existingIds);
    const nextApiKey = (input.apiKey || "").trim() || undefined;
    const nextBaseUrl = (input.baseUrl || "").trim() || undefined;
    nextAccounts.push({
      id: recId,
      label: input.label?.trim().slice(0, 40) || `备用密钥 ${bucket.accounts.length + 1}`,
      isBuiltIn: false,
      baseUrl: nextBaseUrl,
      apiKey: nextApiKey,
      defaultModel: input.defaultModel?.trim() || undefined,
      models: input.models,
      createdAt: nowIso,
      usage: {
        signedIn: Boolean(nextApiKey),
        checkedAt: nowIso,
      },
    });
  }

  setBucket(provider, {
    activeAccountId: input.setActive ? recId : bucket.activeAccountId,
    accounts: nextAccounts,
  });
  const state = getProviderAccountsPublicState(provider);
  const account = state.accounts.find((a) => a.id === recId)!;
  const duplicateOf = account.identityKey
    ? state.accounts
        .filter((a) => a.id !== recId && a.identityKey === account.identityKey)
        .map((a) => ({ id: a.id, label: a.label }))
    : [];
  return { state, account, duplicateOf };
}

/**
 * Keeps the active API profile (usually `default`) synchronized whenever the user
 * updates the module form directly in Settings.
 */
export function syncActiveApiProfileFromModule(
  provider: ApiMultiAccountProviderId,
  cfg: { baseUrl?: string; apiKey?: string; defaultModel?: string; models?: string[] },
): void {
  const bucket = getBucket(provider);
  const idx = bucket.accounts.findIndex((a) => a.id === bucket.activeAccountId);
  if (idx < 0) return;
  const prev = bucket.accounts[idx];
  const nextApiKey = cfg.apiKey !== undefined && cfg.apiKey.trim() !== "" ? cfg.apiKey.trim() : prev.apiKey;
  const nextBaseUrl = cfg.baseUrl !== undefined ? cfg.baseUrl.trim() : prev.baseUrl;
  const nextDefaultModel = cfg.defaultModel !== undefined ? cfg.defaultModel : prev.defaultModel;
  const nextModels = cfg.models !== undefined ? cfg.models : prev.models;
  if (
    prev.apiKey === nextApiKey &&
    prev.baseUrl === nextBaseUrl &&
    prev.defaultModel === nextDefaultModel
  ) {
    return;
  }
  const nextAccounts = [...bucket.accounts];
  nextAccounts[idx] = {
    ...prev,
    baseUrl: nextBaseUrl,
    apiKey: nextApiKey,
    defaultModel: nextDefaultModel,
    models: nextModels,
    usage: {
      signedIn: Boolean(nextApiKey),
      checkedAt: new Date().toISOString(),
    },
  };
  setBucket(provider, { ...bucket, accounts: nextAccounts });
}

export function setActiveProviderAccount(
  provider: MultiAccountProviderId,
  accountId: string,
): ProviderAccountsPublicState {
  const trimmed = accountId.trim();
  const bucket = getBucket(provider);
  if (!bucket.accounts.some((a) => a.id === trimmed)) {
    throw new Error(`Account slot not found for ${provider}: ${trimmed}`);
  }
  setBucket(provider, { ...bucket, activeAccountId: trimmed });
  return getProviderAccountsPublicState(provider);
}

export function updateProviderAccountLabel(
  provider: MultiAccountProviderId,
  accountId: string,
  label: string,
): ProviderAccountsPublicState {
  const trimmedId = accountId.trim();
  const trimmedLabel = label.trim().slice(0, 40);
  if (!trimmedLabel) {
    throw new Error("Account label cannot be empty");
  }
  const bucket = getBucket(provider);
  const idx = bucket.accounts.findIndex((a) => a.id === trimmedId);
  if (idx < 0) {
    throw new Error(`Account slot not found for ${provider}: ${trimmedId}`);
  }
  const nextAccounts = [...bucket.accounts];
  nextAccounts[idx] = { ...nextAccounts[idx], label: trimmedLabel };
  setBucket(provider, { ...bucket, accounts: nextAccounts });
  return getProviderAccountsPublicState(provider);
}

function removeSlotDirectorySafely(isolatedDir: string): void {
  const root = path.resolve(getAccountsRootDir());
  const resolved = path.resolve(isolatedDir);
  if (!resolved.startsWith(`${root}${path.sep}`)) return;
  if (!fs.existsSync(resolved)) return;
  try {
    for (const entry of fs.readdirSync(resolved)) {
      const full = path.join(resolved, entry);
      if (fs.lstatSync(full).isSymbolicLink()) fs.unlinkSync(full);
    }
    const ocCfgDir = path.join(resolved, ".config", "opencode");
    if (fs.existsSync(ocCfgDir)) {
      for (const entry of fs.readdirSync(ocCfgDir)) {
        const full = path.join(ocCfgDir, entry);
        if (fs.lstatSync(full).isSymbolicLink()) fs.unlinkSync(full);
      }
    }
  } catch {
    // Best effort
  }
  fs.rmSync(resolved, { recursive: true, force: true });
}

export function removeProviderAccount(
  provider: MultiAccountProviderId,
  accountId: string,
): ProviderAccountsPublicState {
  const trimmedId = accountId.trim();
  if (trimmedId === DEFAULT_PROVIDER_ACCOUNT_ID) {
    throw new Error("Cannot remove the built-in default account slot");
  }
  const bucket = getBucket(provider);
  const target = bucket.accounts.find((a) => a.id === trimmedId);
  if (!target) {
    throw new Error(`Account slot not found for ${provider}: ${trimmedId}`);
  }
  if (target.isolatedDir) {
    removeSlotDirectorySafely(target.isolatedDir);
  }
  const remaining = bucket.accounts.filter((a) => a.id !== trimmedId);
  const nextActive =
    bucket.activeAccountId === trimmedId ? DEFAULT_PROVIDER_ACCOUNT_ID : bucket.activeAccountId;
  setBucket(provider, { activeAccountId: nextActive, accounts: remaining });
  return getProviderAccountsPublicState(provider);
}

/**
 * Resolves isolated process env for `claude-cli`, `codex-cli`, or `opencode-cli`.
 * Always explicitly pins `default` slots to the real default location so parent env
 * overrides never bleed across slots.
 */
export function resolveExternalCliAccountEnv(
  provider: CliMultiAccountProviderId,
  accountId?: string,
  baseEnv: NodeJS.ProcessEnv = process.env,
): { env: NodeJS.ProcessEnv; accountId: string; isIsolated: boolean; isolatedDir?: string } {
  const bucket = getBucket(provider);
  const effectiveId = accountId?.trim() || bucket.activeAccountId || DEFAULT_PROVIDER_ACCOUNT_ID;
  const realHome = defaultRealHome();

  if (effectiveId === DEFAULT_PROVIDER_ACCOUNT_ID) {
    const cleanEnv: NodeJS.ProcessEnv = { ...baseEnv, HOME: realHome };
    if (provider === "claude-cli") delete cleanEnv.CLAUDE_CONFIG_DIR;
    if (provider === "codex-cli") delete cleanEnv.CODEX_HOME;
    return { env: cleanEnv, accountId: DEFAULT_PROVIDER_ACCOUNT_ID, isIsolated: false };
  }

  const record = bucket.accounts.find((a) => a.id === effectiveId);
  if (!record?.isolatedDir) {
    const cleanEnv: NodeJS.ProcessEnv = { ...baseEnv, HOME: realHome };
    if (provider === "claude-cli") delete cleanEnv.CLAUDE_CONFIG_DIR;
    if (provider === "codex-cli") delete cleanEnv.CODEX_HOME;
    return { env: cleanEnv, accountId: DEFAULT_PROVIDER_ACCOUNT_ID, isIsolated: false };
  }

  const isolatedDir = ensureCliIsolatedDir(provider, record.id);
  const env: NodeJS.ProcessEnv = {
    ...baseEnv,
    TEDCUB_REAL_HOME: realHome,
  };
  if (provider === "claude-cli") {
    env.HOME = realHome;
    env.CLAUDE_CONFIG_DIR = isolatedDir;
  } else if (provider === "codex-cli") {
    env.HOME = realHome;
    env.CODEX_HOME = isolatedDir;
  } else {
    env.HOME = isolatedDir;
  }
  return { env, accountId: record.id, isIsolated: true, isolatedDir };
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function readCodexIdentityFromDir(dir: string): {
  email?: string;
  accountId?: string;
  maskedKey?: string;
  identityKey?: string;
  identityDisplay?: string;
} {
  const authPath = path.join(dir, "auth.json");
  if (!fs.existsSync(authPath)) return {};
  try {
    const data = JSON.parse(fs.readFileSync(authPath, "utf8")) as {
      OPENAI_API_KEY?: string | null;
      tokens?: { id_token?: string; account_id?: string };
    };
    let email: string | undefined;
    let accountId = typeof data?.tokens?.account_id === "string" ? data.tokens.account_id.trim() : undefined;
    if (typeof data?.tokens?.id_token === "string") {
      const payload = decodeJwtPayload(data.tokens.id_token);
      if (typeof payload?.email === "string" && payload.email.trim()) {
        email = payload.email.trim();
      }
      if (!accountId && payload && typeof payload["https://api.openai.com/auth"] === "object") {
        const authClaim = payload["https://api.openai.com/auth"] as Record<string, unknown>;
        if (typeof authClaim?.chatgpt_account_id === "string") {
          accountId = authClaim.chatgpt_account_id.trim();
        }
      }
    }
    const rawApiKey = typeof data?.OPENAI_API_KEY === "string" ? data.OPENAI_API_KEY.trim() : "";
    const maskedKey = rawApiKey ? maskApiKey(rawApiKey) : undefined;
    const identityKey = email
      ? `email:${email.toLowerCase()}`
      : accountId
        ? `acct:${accountId.toLowerCase()}`
        : rawApiKey
          ? `key:${hashShort(`codex|${rawApiKey}`)}`
          : undefined;
    const identityDisplay = email || maskedKey || accountId;
    return { email, accountId, maskedKey, identityKey, identityDisplay };
  } catch {
    return {};
  }
}

function readOpenCodeIdentityFromHome(homeDir: string): {
  identityKey?: string;
  identityDisplay?: string;
  count: number;
} {
  const authPath = path.join(homeDir, ".local", "share", "opencode", "auth.json");
  if (!fs.existsSync(authPath)) return { count: 0 };
  try {
    const raw = fs.readFileSync(authPath, "utf8");
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const entries = Object.entries(parsed || {}).sort(([a], [b]) => a.localeCompare(b));
    if (entries.length === 0) return { count: 0 };
    const canonical = JSON.stringify(entries);
    const names = entries.map(([k]) => k).slice(0, 3);
    const summary = entries.length > 3 ? `${names.join(", ")} +${entries.length - 3}` : names.join(", ");
    return {
      count: entries.length,
      identityKey: `opencode:${hashShort(canonical)}`,
      identityDisplay: summary,
    };
  } catch {
    return { count: 0 };
  }
}

async function probeCliAccount(
  provider: CliMultiAccountProviderId,
  record: StoredProviderAccountRecord,
): Promise<ProviderAccountUsage> {
  const checkedAt = new Date().toISOString();
  const realHome = defaultRealHome();
  const resolved = resolveExternalCliAccountEnv(provider, record.id);
  const env: NodeJS.ProcessEnv = { ...resolved.env, NO_COLOR: "1", FORCE_COLOR: "0" };

  if (provider === "claude-cli") {
    const bin = findExecutableInPath(process.env.CLAUDE_CLI_BIN?.trim() || "claude");
    if (!bin) {
      return { signedIn: false, checkedAt, error: "CLI not installed" };
    }
    const parseClaudeStatus = (raw: string): ProviderAccountUsage | null => {
      const jsonStart = raw.indexOf("{");
      if (jsonStart < 0) return null;
      const parsed = JSON.parse(raw.slice(jsonStart)) as {
        loggedIn?: boolean;
        email?: string;
        authMethod?: string;
        apiProvider?: string;
        organizationName?: string;
      };
      const email =
        typeof parsed.email === "string" && parsed.email.trim() ? parsed.email.trim() : undefined;
      const loggedIn = Boolean(parsed.loggedIn);
      const identityDisplay =
        email || (loggedIn ? parsed.authMethod || parsed.apiProvider || "Signed in" : undefined);
      const identityKey = email
        ? `email:${email.toLowerCase()}`
        : loggedIn && parsed.authMethod
          ? `claude:${parsed.authMethod}:${parsed.organizationName || ""}`.toLowerCase()
          : undefined;
      return {
        signedIn: loggedIn,
        checkedAt,
        email,
        authMethod: parsed.authMethod,
        identityDisplay,
        identityKey: email ? identityKey : undefined,
      };
    };
    try {
      const launch = resolvePlatformSpawn(bin, ["auth", "status", "--json"]);
      const { stdout } = await execFileAsync(launch.command, launch.args, {
        env,
        shell: launch.shell,
        windowsHide: true,
        timeout: 10_000,
      });
      const parsed = parseClaudeStatus(String(stdout || ""));
      if (parsed) return parsed;
      return { signedIn: false, checkedAt };
    } catch (err: any) {
      const combinedOut = `${err?.stdout || ""}\n${err?.stderr || ""}`;
      try {
        const parsed = parseClaudeStatus(combinedOut);
        if (parsed) return parsed;
      } catch {
        // fall through to generic error
      }
      return {
        signedIn: false,
        checkedAt,
        error: String(err?.stderr || err?.message || err).trim().slice(0, 160),
      };
    }
  }

  if (provider === "codex-cli") {
    const codexDir = resolved.isIsolated && resolved.isolatedDir
      ? resolved.isolatedDir
      : path.join(realHome, ".codex");
    const fileId = readCodexIdentityFromDir(codexDir);
    const bin = findExecutableInPath(process.env.CODEX_CLI_BIN?.trim() || "codex");
    if (!bin) {
      return {
        signedIn: Boolean(fileId.identityKey),
        checkedAt,
        email: fileId.email,
        accountId: fileId.accountId,
        identityDisplay: fileId.identityDisplay,
        identityKey: fileId.identityKey,
        error: fileId.identityKey ? undefined : "CLI not installed",
      };
    }
    try {
      const launch = resolvePlatformSpawn(bin, ["login", "status"]);
      const { stdout, stderr } = await execFileAsync(launch.command, launch.args, {
        env,
        shell: launch.shell,
        windowsHide: true,
        timeout: 10_000,
      });
      const combined = `${stdout || ""}\n${stderr || ""}`.trim();
      const signedIn = /logged in/i.test(combined) && !/not logged in/i.test(combined);
      return {
        signedIn,
        checkedAt,
        email: fileId.email,
        accountId: fileId.accountId,
        authMethod: /chatgpt/i.test(combined) ? "chatgpt" : /api/i.test(combined) ? "api_key" : undefined,
        identityDisplay: fileId.identityDisplay || (signedIn ? combined.slice(0, 48) : undefined),
        identityKey: fileId.identityKey,
      };
    } catch (err: any) {
      const combined = `${err?.stdout || ""}\n${err?.stderr || ""}`.trim();
      const notLogged = /not logged in/i.test(combined);
      return {
        signedIn: !notLogged && Boolean(fileId.identityKey),
        checkedAt,
        email: fileId.email,
        accountId: fileId.accountId,
        identityDisplay: fileId.identityDisplay,
        identityKey: fileId.identityKey,
        ...(notLogged ? {} : { error: combined.slice(0, 160) || String(err?.message || err).slice(0, 160) }),
      };
    }
  }

  // opencode-cli
  const homeDir = resolved.isIsolated && resolved.isolatedDir ? resolved.isolatedDir : realHome;
  const fileId = readOpenCodeIdentityFromHome(homeDir);
  const bin = findExecutableInPath(process.env.OPENCODE_CLI_BIN?.trim() || "opencode");
  if (!bin) {
    return {
      signedIn: fileId.count > 0,
      checkedAt,
      identityDisplay: fileId.identityDisplay,
      identityKey: fileId.identityKey,
      error: fileId.count > 0 ? undefined : "CLI not installed",
    };
  }
  try {
    const args = resolved.isIsolated ? ["--standalone", "auth", "list"] : ["auth", "list"];
    const launch = resolvePlatformSpawn(bin, args);
    const { stdout, stderr } = await execFileAsync(launch.command, launch.args, {
      env,
      shell: launch.shell,
      windowsHide: true,
      timeout: 12_000,
    });
    const combined = `${stdout || ""}\n${stderr || ""}`.trim();
    const lines = combined
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !/no authenticated integrations/i.test(l));
    const signedIn = lines.length > 0 || fileId.count > 0;
    const cliSummary = lines.length > 0 ? `${lines.length} 个已授权` : undefined;
    return {
      signedIn,
      checkedAt,
      identityDisplay: fileId.identityDisplay || cliSummary,
      identityKey: fileId.identityKey,
    };
  } catch (err: any) {
    return {
      signedIn: fileId.count > 0,
      checkedAt,
      identityDisplay: fileId.identityDisplay,
      identityKey: fileId.identityKey,
      error: String(err?.stderr || err?.message || err).trim().slice(0, 160),
    };
  }
}

export async function refreshProviderAccounts(
  provider: MultiAccountProviderId,
  accountId?: string,
): Promise<ProviderAccountsPublicState> {
  if (isApiMultiAccountProvider(provider)) {
    return getProviderAccountsPublicState(provider);
  }
  const bucket = getBucket(provider);
  const targets = accountId?.trim()
    ? bucket.accounts.filter((a) => a.id === accountId.trim())
    : bucket.accounts;
  if (targets.length === 0) {
    throw new Error(`Account slot not found for ${provider}: ${accountId}`);
  }
  const results = await Promise.all(
    targets.map(async (rec) => ({ id: rec.id, usage: await probeCliAccount(provider, rec) })),
  );
  const byId = new Map(results.map((r) => [r.id, r.usage]));
  const latest = getBucket(provider);
  setBucket(provider, {
    ...latest,
    accounts: latest.accounts.map((a) => (byId.has(a.id) ? { ...a, usage: byId.get(a.id) } : a)),
  });
  return getProviderAccountsPublicState(provider);
}
