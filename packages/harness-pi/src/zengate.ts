import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ZENGATE_FREE_MODELS_INTEL_ORDER } from "@chat-sop/provider-plugins";
import { findExecutableInPath } from "./external-cli.js";
import { getGatewayPlatformAdapter } from "./platform/index.js";
import { resolvePlatformSpawn } from "./process-guard.js";
import {
  isManagedServiceRunning,
  recordManagedServicePid,
  stopManagedService,
  type ManagedServiceStopResult,
} from "./service-lifecycle.js";

const ZENGATE_EXCLUDED_MODELS = new Set([
  "liquid/lfm-3-1.7b:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "recursive/flint-v1.1:free",
]);

export interface ZenGateModelInfo {
  id: string;
  contextWindow: number;
  state: string;
}

export interface ZenGateRuntimeInfo {
  detected: boolean;
  running: boolean;
  managedByTedcub: boolean;
  baseUrl: string;
  apiKey: string;
  defaultModel: string;
  models: ZenGateModelInfo[];
}

export function getZenHome(): string {
  return getGatewayPlatformAdapter().getZenGateHomeDir();
}

export function readZenConfig(): { port: number; mainKey: string; exists: boolean } {
  const cfgPath = path.join(getZenHome(), "config.json");
  if (!fs.existsSync(cfgPath)) {
    return { port: 8787, mainKey: "", exists: false };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as {
      port?: number | string;
      mainKey?: string;
    };
    const port = Number(raw.port) || 8787;
    return { port, mainKey: String(raw.mainKey || ""), exists: true };
  } catch {
    return { port: 8787, mainKey: "", exists: false };
  }
}

export function findZenBinary(): string | null {
  if (process.env.ZEN_GATE_BIN && fs.existsSync(process.env.ZEN_GATE_BIN)) {
    return process.env.ZEN_GATE_BIN;
  }
  const found = findExecutableInPath("zen-gate") || findExecutableInPath("zengate");
  if (found) return found;
  const homeBin = getGatewayPlatformAdapter().getZenGateDefaultBinPath();
  if (fs.existsSync(homeBin)) return homeBin;
  return null;
}

async function isHealthOk(baseUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function ensureZenGateRunning(options?: {
  autoStart?: boolean;
}): Promise<ZenGateRuntimeInfo> {
  let cfg = readZenConfig();
  let baseUrl = `http://127.0.0.1:${cfg.port}`;
  const bin = findZenBinary();
  let running = await isHealthOk(baseUrl);

  if (!running && options?.autoStart !== false) {
    if (bin) {
      const zenHome = getZenHome();
      fs.mkdirSync(zenHome, { recursive: true });
      const logFd = fs.openSync(path.join(zenHome, "headless.out.log"), "a");
      const launch = resolvePlatformSpawn(bin, ["-no-tray"]);
      const child = spawn(launch.command, launch.args, {
        detached: true,
        shell: launch.shell,
        windowsVerbatimArguments: launch.windowsVerbatimArguments,
        windowsHide: true,
        stdio: ["ignore", logFd, logFd],
      });
      let spawnFailed = false;
      child.on("error", () => {
        spawnFailed = true;
      });
      if (child.pid) {
        recordManagedServicePid("zengate", child.pid, cfg.port);
      }
      child.unref();
      fs.closeSync(logFd);

      const adapter = getGatewayPlatformAdapter();
      for (let i = 0; i < adapter.zenGateStartMaxTicks && !spawnFailed; i += 1) {
        await new Promise((r) => setTimeout(r, adapter.zenGatePollIntervalMs));
        // Re-read config on each probe in case ZenGate freshly generated config.json / port / mainKey on first run
        const freshCfg = readZenConfig();
        if (freshCfg.exists) {
          cfg = freshCfg;
          baseUrl = `http://127.0.0.1:${cfg.port}`;
        }
        if (await isHealthOk(baseUrl)) {
          running = true;
          break;
        }
      }
    }
  }

  // First-ever launch may flush config.json slightly after /health comes up; poll briefly for mainKey
  if (running && !cfg.mainKey) {
    for (let i = 0; i < 8; i += 1) {
      const freshCfg = readZenConfig();
      if (freshCfg.mainKey) {
        cfg = freshCfg;
        baseUrl = `http://127.0.0.1:${cfg.port}`;
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  let models: ZenGateModelInfo[] = [];
  let defaultModel = ZENGATE_FREE_MODELS_INTEL_ORDER[0];

  if (running && cfg.mainKey) {
    try {
      const headers = { Authorization: `Bearer ${cfg.mainKey}` };
      const [modelsRes, stateRes] = await Promise.all([
        fetch(`${baseUrl}/v1/models`, { headers, signal: AbortSignal.timeout(4000) }),
        fetch(`${baseUrl}/admin/api/state`, { headers, signal: AbortSignal.timeout(4000) }).catch(
          () => null,
        ),
      ]);

      const stateMap = new Map<string, string>();
      if (stateRes && stateRes.ok) {
        const stateJson = (await stateRes.json()) as {
          models?: Array<{ id: string; state?: string }>;
          settings?: { defaultModel?: string };
        };
        if (stateJson.settings?.defaultModel) {
          defaultModel = stateJson.settings.defaultModel;
        }
        for (const m of stateJson.models || []) {
          stateMap.set(m.id, m.state || "unknown");
        }
      }

      if (modelsRes.ok) {
        const json = (await modelsRes.json()) as {
          data?: Array<{ id: string; context_window?: number }>;
        };
        const rawList = (json.data || []).filter(
          (m) =>
            !m.id.endsWith(" (light)") &&
            !m.id.endsWith(" (deep)") &&
            !ZENGATE_EXCLUDED_MODELS.has(m.id),
        );
        const intelRank = new Map(
          ZENGATE_FREE_MODELS_INTEL_ORDER.map((id, idx) => [id, idx] as const),
        );
        models = rawList
          .map((m) => ({
            id: m.id,
            contextWindow: m.context_window || 200000,
            state: stateMap.get(m.id) || "unknown",
          }))
          .sort((a, b) => {
            const ra = intelRank.get(a.id) ?? 999;
            const rb = intelRank.get(b.id) ?? 999;
            if (ra !== rb) return ra - rb;
            return a.id.localeCompare(b.id);
          });

        const topHit = ZENGATE_FREE_MODELS_INTEL_ORDER.find((id) =>
          models.some((m) => m.id === id),
        );
        if (topHit) {
          defaultModel = topHit;
        } else if (models.length > 0 && !models.some((m) => m.id === defaultModel)) {
          defaultModel = models[0].id;
        }
      }
    } catch {
      // keep fallback list
    }
  }

  return {
    detected: Boolean(bin) || cfg.exists || running,
    running,
    managedByTedcub: running && isManagedServiceRunning("zengate"),
    baseUrl,
    apiKey: cfg.mainKey,
    defaultModel,
    models,
  };
}

export async function stopZenGateService(): Promise<ManagedServiceStopResult> {
  const cfg = readZenConfig();
  const baseUrl = `http://127.0.0.1:${cfg.port}`;
  return stopManagedService("zengate", () => isHealthOk(baseUrl));
}
