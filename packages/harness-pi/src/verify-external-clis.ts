import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SopKernel } from "@chat-sop/sop-kernel";
import { AGY_PLUGIN_PRESET_MODELS, BUILTIN_PROVIDER_PLUGINS } from "@chat-sop/provider-plugins";
import {
  buildCliInvocation,
  ChatSopEngine,
  detectInstalledExternalClis,
  parseAgyModelsOutput,
  runExternalCliTurn,
} from "./index.js";

function writeMockScript(dir: string, filename: string, body: string): string {
  const full = path.join(dir, filename);
  fs.writeFileSync(full, `#!/usr/bin/env node\n${body}\n`, { mode: 0o755 });
  if (process.platform === "win32") {
    const cmdPath = full.replace(/\.mjs$/i, ".cmd");
    fs.writeFileSync(cmdPath, `@echo off\r\n"${process.execPath}" "${full}" %*\r\n`, "utf8");
    return cmdPath;
  }
  return full;
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tedcub-ext-cli-"));

  // 1. Mock Claude Code CLI (`claude -p --output-format stream-json --verbose [--resume sid]`)
  const mockClaude = writeMockScript(
    tmpDir,
    "mock-claude.mjs",
    `
const args = process.argv.slice(2);
const resumeIdx = args.indexOf("--resume");
const sid = resumeIdx >= 0 ? args[resumeIdx + 1] : "claude_sess_001";
let stdin = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (stdin += c));
process.stdin.on("end", () => {
  const out = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
  out({ type: "system", subtype: "init", session_id: sid });
  out({ type: "assistant", message: { content: [{ type: "tool_use", id: "t1", name: "Read", input: { file: "README.md" } }] } });
  out({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", is_error: false }] } });
  const reply = resumeIdx >= 0 ? "Claude resumed ok: " + stdin.trim().slice(-24) : "Claude hello: " + stdin.trim().slice(-24);
  out({ type: "stream_event", event: { delta: { type: "text_delta", text: reply } } });
  out({ type: "result", session_id: sid, result: reply, usage: { input_tokens: 120, output_tokens: 45, cache_read_input_tokens: 80 } });
});
`,
  );

  // 2. Mock Codex CLI (`codex -a <approval> -s <sandbox> exec --json` / `... exec resume <sid> --json`)
  const mockCodex = writeMockScript(
    tmpDir,
    "mock-codex.mjs",
    `
const args = process.argv.slice(2);
const execIdx = args.indexOf("exec");
const isResume = execIdx >= 0 && args[execIdx + 1] === "resume";
const sid = isResume ? args[execIdx + 2] : "codex_thread_002";
const sandboxIdx = args.indexOf("-s");
const approvalIdx = args.indexOf("-a");
const sandbox = sandboxIdx >= 0 ? args[sandboxIdx + 1] : "unset";
const approval = approvalIdx >= 0 ? args[approvalIdx + 1] : "unset";
let stdin = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (stdin += c));
process.stdin.on("end", () => {
  const out = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
  out({ type: "thread.started", thread_id: sid });
  out({ type: "item.started", item: { id: "cmd_1", type: "command_execution", command: "ls -la" } });
  out({ type: "item.completed", item: { id: "cmd_1", type: "command_execution", command: "ls -la", status: "completed", exit_code: 0 } });
  const reply = (isResume ? "Codex resumed ok" : "Codex fresh ok") + " [" + sandbox + "/" + approval + "]";
  out({ type: "item.completed", item: { id: "msg_1", type: "agent_message", text: reply } });
  out({ type: "turn.completed", usage: { input_tokens: 210, output_tokens: 60, cached_input_tokens: 100 } });
});
`,
  );

  // 3. Mock OpenCode CLI (`opencode run --format json [--session <sid>] <prompt>`)
  const mockOpenCode = writeMockScript(
    tmpDir,
    "mock-opencode.mjs",
    `
const args = process.argv.slice(2);
const sessIdx = args.indexOf("--session");
const sid = sessIdx >= 0 ? args[sessIdx + 1] : "oc_sess_003";
const out = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
out({ type: "tool_use", sessionID: sid, part: { type: "tool", callID: "oc_1", tool: "grep", state: { status: "completed" } } });
out({ type: "text", sessionID: sid, part: { type: "text", text: sessIdx >= 0 ? "OpenCode resumed ok" : "OpenCode fresh ok" } });
out({ type: "step_finish", sessionID: sid, part: { tokens: { input: 95, output: 30, cache: { read: 40 } } } });
`,
  );

  const prevEnv = {
    CLAUDE_CLI_BIN: process.env.CLAUDE_CLI_BIN,
    CODEX_CLI_BIN: process.env.CODEX_CLI_BIN,
    OPENCODE_CLI_BIN: process.env.OPENCODE_CLI_BIN,
  };
  let kernel: SopKernel | null = null;

  try {
    process.env.CLAUDE_CLI_BIN = mockClaude;
    process.env.CODEX_CLI_BIN = mockCodex;
    process.env.OPENCODE_CLI_BIN = mockOpenCode;

    // A. Direct runner tests (Turn 1 fresh + Turn 2 resume + cross-CLI session isolation)
    const c1 = await runExternalCliTurn("claude-cli", { model: "claude-sonnet-4-5", prompt: "ping claude" });
    assert.equal(c1.ok, true, `claude fresh failed: ${c1.error}`);
    assert.equal(c1.sessionId, "claude:claude_sess_001");
    assert.equal(c1.steps.length, 1);
    assert.equal(c1.steps[0].state, "done");
    assert.equal(c1.inputTokens, 120);

    const c2 = await runExternalCliTurn("claude-cli", {
      model: "claude-sonnet-4-5",
      prompt: "second turn",
      existingSessionId: c1.sessionId,
    });
    assert.equal(c2.ok, true);
    assert.equal(c2.resumed, true);
    assert.ok(c2.text.includes("Claude resumed ok"));

    const x1 = await runExternalCliTurn("codex-cli", {
      model: "gpt-5.3-codex",
      prompt: "ping codex",
      // Passing a claude session id must be ignored cleanly (no cross-CLI session collision)
      existingSessionId: c1.sessionId,
      authPolicy: { preset: "full-auto", sandboxMode: "full-access", approvalPolicy: "never" },
    });
    assert.equal(x1.ok, true, `codex fresh failed: ${x1.error}`);
    assert.equal(x1.resumed, false);
    assert.equal(x1.sessionId, "codex:codex_thread_002");
    assert.equal(x1.steps.length, 1);
    assert.equal(x1.text, "Codex fresh ok [danger-full-access/never]");

    const x2 = await runExternalCliTurn("codex-cli", {
      model: "gpt-5.3-codex",
      prompt: "resume codex",
      existingSessionId: x1.sessionId,
      authPolicy: { preset: "full-auto", sandboxMode: "full-access", approvalPolicy: "never" },
    });
    assert.equal(x2.ok, true);
    assert.equal(x2.resumed, true);
    assert.equal(x2.text, "Codex resumed ok [danger-full-access/never]");

    // A2. Unit checks on buildCliInvocation across all 3 CLIs x 4 unified tiers (fresh + resume)
    const extraDir = path.join(tmpDir, "extra-ws");
    fs.mkdirSync(extraDir, { recursive: true });
    const codexRo = buildCliInvocation("codex-cli", {
      prompt: "hi",
      authPolicy: { preset: "readonly", sandboxMode: "read-only", approvalPolicy: "on-request" },
    });
    assert.deepEqual(codexRo.args.slice(0, 4), ["-a", "never", "-s", "read-only"]);
    const codexWs = buildCliInvocation("codex-cli", {
      prompt: "hi",
      cwd: tmpDir,
      authPolicy: {
        preset: "workspace",
        sandboxMode: "workspace-write",
        approvalPolicy: "auto-safe",
        allowedDirectories: [extraDir],
      },
    });
    assert.deepEqual(codexWs.args.slice(0, 4), ["-a", "never", "-s", "workspace-write"]);
    assert.ok(codexWs.args.includes("--add-dir") && codexWs.args.includes(extraDir));
    const codexResumeFull = buildCliInvocation("codex-cli", {
      prompt: "hi",
      rawSessionId: "tid_9",
      authPolicy: {
        preset: "full-auto",
        sandboxMode: "full-access",
        approvalPolicy: "never",
      },
    });
    assert.deepEqual(codexResumeFull.args.slice(0, 9), [
      "-a",
      "never",
      "-s",
      "danger-full-access",
      "exec",
      "resume",
      "tid_9",
      "--json",
      "--skip-git-repo-check",
    ]);

    const claudeRo = buildCliInvocation("claude-cli", {
      prompt: "hi",
      authPolicy: { preset: "readonly", sandboxMode: "read-only", approvalPolicy: "on-request" },
    });
    assert.ok(claudeRo.args.includes("--permission-mode") && claudeRo.args.includes("plan"));
    assert.ok(claudeRo.args.includes("--disallowedTools"));
    const claudeFull = buildCliInvocation("claude-cli", {
      prompt: "hi",
      authPolicy: { preset: "full-auto", sandboxMode: "full-access", approvalPolicy: "never" },
    });
    assert.ok(claudeFull.args.includes("bypassPermissions"));

    const ocFull = buildCliInvocation("opencode-cli", {
      prompt: "hi",
      authPolicy: { preset: "full-auto", sandboxMode: "full-access", approvalPolicy: "never" },
    });
    assert.ok(ocFull.args.includes("--auto"));
    const ocRo = buildCliInvocation("opencode-cli", {
      prompt: "hi",
      authPolicy: { preset: "readonly", sandboxMode: "read-only", approvalPolicy: "on-request" },
    });
    assert.equal(ocRo.args.includes("--auto"), false);

    const o1 = await runExternalCliTurn("opencode-cli", { model: "default", prompt: "ping opencode" });
    assert.equal(o1.ok, true, `opencode fresh failed: ${o1.error}`);
    assert.equal(o1.sessionId, "opencode:oc_sess_003");
    assert.equal(o1.text, "OpenCode fresh ok");

    const o2 = await runExternalCliTurn("opencode-cli", {
      model: "default",
      prompt: "resume opencode",
      existingSessionId: o1.sessionId,
    });
    assert.equal(o2.ok, true);
    assert.equal(o2.resumed, true);
    assert.equal(o2.text, "OpenCode resumed ok");

    // B. End-to-end ChatSopEngine integration with segment session persistence
    const dataDir = path.join(tmpDir, "data");
    kernel = new SopKernel({
      dataDir,
      rolloverSoftTokenLimit: 12000,
      rolloverWindowTurns: 6,
    });
    const engine = new ChatSopEngine(kernel, { mode: "claude-cli", model: "claude-sonnet-4-5" });
    const room = kernel.createRoom({ kind: "direct", name: "CLI Test Partner" });
    const t1 = await engine.sendMessage(room.id, "hello from Tedcub");
    assert.ok(t1.assistantMessage.content.includes("Claude hello"));
    const seg = kernel.getActiveSegmentMeta(room.id);
    assert.equal(seg.cliSessionId, "claude:claude_sess_001");

    // Switch provider mid-segment to codex-cli -> must seamlessly start fresh codex thread without crash
    // and propagate room auth preset (Issue #5 regression: group/room full-auto + resume + 3-tier switch)
    await engine.updateLlmConfig({ mode: "codex-cli", model: "gpt-5.3-codex" });
    engine.updateRoomAuth(room.id, { preset: "full-auto" });
    const t2 = await engine.sendMessage(room.id, "now codex takes over");
    assert.equal(t2.assistantMessage.content, "Codex fresh ok [danger-full-access/never]");
    assert.equal(kernel.getActiveSegmentMeta(room.id).cliSessionId, "codex:codex_thread_002");

    // Resumed turn in full-auto must preserve danger-full-access/never
    const t3 = await engine.sendMessage(room.id, "follow up in full-auto");
    assert.equal(t3.assistantMessage.content, "Codex resumed ok [danger-full-access/never]");

    // Switching mid-thread across readonly / workspace / full-auto syncs sandbox immediately
    engine.updateRoomAuth(room.id, { preset: "readonly" });
    const t4 = await engine.sendMessage(room.id, "check readonly");
    assert.equal(t4.assistantMessage.content, "Codex resumed ok [read-only/never]");
    engine.updateRoomAuth(room.id, { preset: "workspace" });
    const t5 = await engine.sendMessage(room.id, "check workspace");
    assert.equal(t5.assistantMessage.content, "Codex resumed ok [workspace-write/never]");
    engine.updateRoomAuth(room.id, { preset: "full-auto" });
    const t6 = await engine.sendMessage(room.id, "check full-auto again");
    assert.equal(t6.assistantMessage.content, "Codex resumed ok [danger-full-access/never]");

    // C. Live CLI detector check & Gemini Helium preset/default contract
    const detected = detectInstalledExternalClis();
    assert.equal(detected.length, 7);
    assert.ok(detected.every((d) => typeof d.installed === "boolean"));

    const agyPlugin = BUILTIN_PROVIDER_PLUGINS.find((p) => p.id === "gemini-cli");
    assert.equal(agyPlugin?.defaultModel, "gemini-helium-high");
    for (const tier of ["gemini-helium-xhigh", "gemini-helium-high", "gemini-helium-medium", "gemini-helium-low"]) {
      assert.ok(AGY_PLUGIN_PRESET_MODELS.includes(tier), `Missing ${tier} in AGY_PLUGIN_PRESET_MODELS`);
    }
    const parsedHelium = parseAgyModelsOutput(
      "⠋ Fetching available models...\ngemini-helium-high            Gemini Helium (High)\ngemini-helium-xhigh           Gemini Helium (XHigh)\n",
    );
    assert.deepEqual(parsedHelium, ["gemini-helium-high", "gemini-helium-xhigh"]);

    console.log(
      "PASS: External CLI suite (claude-cli + codex-cli + opencode-cli streaming, tool steps, resume, cross-CLI isolation & engine E2E)",
    );
  } finally {
    if (prevEnv.CLAUDE_CLI_BIN === undefined) delete process.env.CLAUDE_CLI_BIN;
    else process.env.CLAUDE_CLI_BIN = prevEnv.CLAUDE_CLI_BIN;
    if (prevEnv.CODEX_CLI_BIN === undefined) delete process.env.CODEX_CLI_BIN;
    else process.env.CODEX_CLI_BIN = prevEnv.CODEX_CLI_BIN;
    if (prevEnv.OPENCODE_CLI_BIN === undefined) delete process.env.OPENCODE_CLI_BIN;
    else process.env.OPENCODE_CLI_BIN = prevEnv.OPENCODE_CLI_BIN;
    kernel?.dispose();
    kernel = null;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
