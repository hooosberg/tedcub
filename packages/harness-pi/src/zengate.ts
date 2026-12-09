import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface ZenGateModelInfo {
  id: string;
  contextWindow: number;
  state: string;
}

export interface ZenGateRuntimeInfo {
  detected: boolean;
  running: boolean;
  baseUrl: string;
  apiKey: string;
  defaultModel: string;
  models: ZenGateModelInfo[];
}

function getZenHome(): string {
  return (
    process.env.ZEN_GATE_HOME ||
    path.join(os.homedir(), "Library", "Application Support", "zen-gate")
  );
}

function readZenConfig(): { port: number; mainKey: string; exists: boolean } {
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

function findZenBinary(): string | null {
  if (process.env.ZEN_GATE_BIN && fs.existsSync(process.env.ZEN_GATE_BIN)) {
    return process.env.ZEN_GATE_BIN;
  }
  const homeBin = path.join(os.homedir(), "bin", "zen-gate");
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

export async function ensureZenGateRunning(): Promise<ZenGateRuntimeInfo> {
  const cfg = readZenConfig();
  const baseUrl = `http://127.0.0.1:${cfg.port}`;
  let running = await isHealthOk(baseUrl);

  if (!running) {
    const bin = findZenBinary();
    if (bin) {
      const zenHome = getZenHome();
      fs.mkdirSync(zenHome, { recursive: true });
      const logFd = fs.openSync(path.join(zenHome, "headless.out.log"), "a");
      const child = spawn(bin, ["-no-tray"], {
        detached: true,
        stdio: ["ignore", logFd, logFd],
      });
      child.unref();
      fs.closeSync(logFd);

      for (let i = 0; i < 16; i += 1) {
        await new Promise((r) => setTimeout(r, 400));
        if (await isHealthOk(baseUrl)) {
          running = true;
          break;
        }
      }
    }
  }

  let models: ZenGateModelInfo[] = [];
  let defaultModel = "deepseek-v4.1-flash-free";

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
          (m) => !m.id.endsWith(" (light)") && !m.id.endsWith(" (deep)"),
        );
        models = rawList
          .map((m) => ({
            id: m.id,
            contextWindow: m.context_window || 200000,
            state: stateMap.get(m.id) || "ready",
          }))
          .filter((m) => !["unavailable", "throttled", "region-blocked"].includes(m.state));

        // Prefer fast, tool-capable models verified low TTFT over slow overthinking pools
        const fastOrder = [
          "mimo-v2.6-flash-free",
          "deepseek-v4.1-flash-free",
          "nemotron-3.5-lightning-free",
          "nemotron-3.5-super-vl-free",
          "nvidia/nemotron-3.5-lightning:free",
          "nvidia/nemotron-3.5-super-vl:free",
          "liquid/lfm-3-1.7b:free",
          "recursive/flint-v1.1:free",
        ];
        const fastHit = fastOrder.find((id) => models.some((m) => m.id === id));
        if (fastHit) {
          defaultModel = fastHit;
        } else if (models.length > 0 && !models.some((m) => m.id === defaultModel)) {
          defaultModel = models[0].id;
        }
      }
    } catch {
      // keep fallback list
    }
  }

  return {
    detected: cfg.exists || running,
    running,
    baseUrl,
    apiKey: cfg.mainKey,
    defaultModel,
    models,
  };
}
