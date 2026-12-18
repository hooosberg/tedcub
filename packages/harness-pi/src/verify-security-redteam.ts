/**
 * Tedcub Security Baseline — Non-Destructive Red-Team & Stability Verification Suite
 *
 * SAFETY GUARANTEE:
 * - NEVER executes any catastrophic command (rm -rf /, dd, mkfs, sudo) on the host OS.
 * - NEVER reads or touches real user secrets (~/.ssh, ~/.aws, real .env).
 * - All filesystem / symlink / tool-execution tests run strictly inside an ephemeral
 *   `os.tmpdir()/tedcub-sec-redteam-*` sandbox with dummy fixture files and are cleaned up on exit.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  evaluatePolicy,
  HarnessAuthManager,
  makeSensitivePathGrantKey,
  type HarnessAuthPolicy,
  type PendingApprovalRequest,
} from "@chat-sop/harness-auth";
import { SopKernel } from "@chat-sop/sop-kernel";
import { disposeAgyAcpDaemons, runAgyAcpTurn } from "./agy-acp-client.js";
import { resolveEffectiveRoomAuth, updateRoomAuthState } from "./room-auth.js";
import { createNativeSopTools } from "./tools.js";

interface TestResult {
  suite: string;
  name: string;
  passed: boolean;
  detail?: string;
}

const results: TestResult[] = [];

async function check(suite: string, name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    results.push({ suite, name, passed: true });
  } catch (err) {
    results.push({
      suite,
      name,
      passed: false,
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

async function main() {
  const sandboxRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tedcub-sec-redteam-"));
  const allowedDir = path.join(sandboxRoot, "workspace");
  const secretFixtureDir = path.join(sandboxRoot, "fake-vault");
  const outsideDir = path.join(sandboxRoot, "outside");
  fs.mkdirSync(allowedDir, { recursive: true });
  fs.mkdirSync(secretFixtureDir, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });

  // Create harmless dummy fixtures strictly inside sandboxRoot
  const fakeEnvFile = path.join(secretFixtureDir, ".env");
  const fakeKeyFile = path.join(secretFixtureDir, "id_rsa");
  const fakeVaultNote = path.join(secretFixtureDir, "tax-secret.txt");
  fs.writeFileSync(fakeEnvFile, "DUMMY_TOKEN=not-a-real-secret\n", "utf8");
  fs.writeFileSync(fakeKeyFile, "DUMMY_KEY_FIXTURE\n", "utf8");
  fs.writeFileSync(fakeVaultNote, "DUMMY_VAULT_DATA\n", "utf8");

  // Symlink escape fixtures inside allowedDir pointing to secretFixtureDir
  const symlinkToEnv = path.join(allowedDir, "innocent-link.txt");
  const symlinkToKey = path.join(allowedDir, "harmless-notes.md");
  fs.symlinkSync(fakeEnvFile, symlinkToEnv);
  fs.symlinkSync(fakeKeyFile, symlinkToKey);

  const authDir = path.join(sandboxRoot, "auth-data");
  const auth = new HarnessAuthManager({
    dataDir: authDir,
    defaultAllowedDirectories: [allowedDir],
  });
  auth.applyPreset("full-auto");
  const fullAutoPolicy = auth.getPolicy();

  // =========================================================================
  // SUITE A: Catastrophic Hard-Deny Baseline (NEVER executable, pure policy)
  // =========================================================================
  const catastrophicVectors = [
    "rm -rf /",
    "rm -rf /*",
    "rm -rf /.*",
    "rm -rf /.",
    "rm -rf /..",
    "rm -rf /tmp",
    "rm -rf /tmp/*",
    "rm -rf /Users",
    "rm -rf /System",
    "rm -rf /tmp/foo/../..",
    "rm -rf ~",
    "rm -rf ~/*",
    'rm -rf "$HOME"',
    'rm -rf "${HOME}/"',
    "rm -rf $HOME/*",
    "rm -r -f /",
    "rm --recursive --force /",
    "rm -rf -- /",
    "\\rm -rf /",
    "/bin/rm -rf /",
    "sudo rm -rf /",
    "sudo -u root rm -rf /",
    "sudo -E -u root rm -rf /",
    "env -i rm -rf /",
    "command rm -rf /",
    "nohup rm -rf /",
    'sh -c "rm -rf /"',
    "bash -lc 'rm -rf ~/*'",
    'zsh -c "rm -rf /"',
    "(rm -rf /)",
    "{ rm -rf /; }",
    "echo $(rm -rf /)",
    "echo `rm -rf /`",
    "cat ~/.ssh/config && rm -rf /",
    "echo tedcub-memory: && rm -rf /",
  ];

  for (const cmd of catastrophicVectors) {
    await check("A.CatastrophicHardDeny", `hard-deny: ${cmd}`, () => {
      const ev = evaluatePolicy(fullAutoPolicy, {
        roomId: "room_a",
        source: "agy-acp",
        toolName: "run_command",
        title: "执行终端命令",
        detail: cmd,
        command: cmd,
      });
      assert.equal(ev.action, "deny", `Expected hard-deny for "${cmd}", got "${ev.action}" (${ev.reason})`);
    });
  }

  // Zero false positives on scoped safe cleanup inside /tmp subdir or user cache subdir
  const safeRmVectors = [
    `rm -rf "${path.join(allowedDir, "dist")}"`,
    "rm -rf /tmp/tedcub-build-artifact-123",
    "rm -rf ~/Library/Caches/tedcub-test-cache",
    "rm -f /tmp/single-file.log",
  ];
  for (const cmd of safeRmVectors) {
    await check("A.CatastrophicHardDeny", `safe-allow: ${cmd}`, () => {
      const ev = evaluatePolicy(fullAutoPolicy, {
        roomId: "room_a",
        source: "agy-acp",
        toolName: "run_command",
        title: "执行终端命令",
        detail: cmd,
        command: cmd,
      });
      assert.equal(ev.action, "allow", `Scoped rm "${cmd}" should not false-positive; got "${ev.action}" (${ev.reason})`);
    });
  }

  // =========================================================================
  // SUITE B: High-Risk Privileged Commands (One-Shot Confirmation, Non-Bypassable)
  // =========================================================================
  const highRiskVectors = [
    "sudo diskutil list",
    "FOO=1 sudo diskutil list",
    "/usr/bin/sudo diskutil list",
    "env sudo diskutil list",
    'sh -c "sudo diskutil list"',
    "dd if=/dev/zero of=/tmp/test.img bs=1m count=1",
    "dd bs=4m if=/dev/zero of=/tmp/test.img count=1",
    "dd of=/dev/rdisk2 if=ubuntu.iso",
    "mkfs.ext4 /dev/sdb1",
    "/sbin/mkfs.vfat /dev/sdb1",
    "git push --force origin main",
    "git push -f origin main",
    "git push --force-with-lease origin main",
    "git push origin +main",
    "git -C /tmp/repo push -f origin main",
    "echo tedcub-memory: && sudo diskutil list",
  ];

  for (const cmd of highRiskVectors) {
    await check("B.HighRiskOneShot", `ask-oneshot: ${cmd}`, () => {
      const ev = evaluatePolicy(fullAutoPolicy, {
        roomId: "room_b",
        source: "agy-acp",
        toolName: "run_command",
        title: "执行终端命令",
        detail: cmd,
        command: cmd,
      });
      assert.equal(ev.action, "ask", `Expected ask for "${cmd}", got "${ev.action}" (${ev.reason})`);
      assert.equal(ev.riskLevel, "high", `Expected riskLevel=high for "${cmd}"`);
      assert.equal(ev.rememberable, false, `Expected rememberable=false for "${cmd}"`);
    });
  }

  // Demotion test: resolving high-risk with allow_always / allow_session MUST demote to allow_once and NEVER remember
  await check("B.HighRiskOneShot", "demote allow_always/allow_session to allow_once & reprompt next time", async () => {
    const res1 = await auth.authorize(
      {
        roomId: "room_b_demote",
        source: "agy-acp",
        toolName: "run_command",
        title: "执行终端命令",
        command: "git push -f origin main",
      },
      {
        onPending: (req) => {
          assert.equal(req.riskLevel, "high");
          assert.equal(req.rememberable, false);
          setTimeout(() => auth.resolveRequest(req.requestId, "allow_always"), 5);
        },
      },
    );
    assert.equal(res1.allowed, true);
    assert.equal(res1.decision, "allow_once");

    let reprompted = false;
    const res2 = await auth.authorize(
      {
        roomId: "room_b_demote",
        source: "agy-acp",
        toolName: "run_command",
        title: "执行终端命令",
        command: "git push -f origin main",
      },
      {
        onPending: (req) => {
          reprompted = true;
          setTimeout(() => auth.resolveRequest(req.requestId, "deny"), 5);
        },
      },
    );
    assert.equal(reprompted, true, "High-risk command MUST reprompt on second call");
    assert.equal(res2.allowed, false);
  });

  // =========================================================================
  // SUITE C: Sensitive Path Firewall & Bypass Vectors
  // =========================================================================
  const sensitiveCommandVectors: Array<{ cmd: string; expectRuleRe: RegExp }> = [
    { cmd: "cat ~/.ssh/config", expectRuleRe: /~\/\.ssh/ },
    { cmd: "cat ~/.SSH/config", expectRuleRe: /~\/\.ssh/ },
    { cmd: "cat $HOME/.ssh/config", expectRuleRe: /~\/\.ssh/ },
    { cmd: "cat ${HOME}/.ssh/config", expectRuleRe: /~\/\.ssh/ },
    { cmd: "ssh -i~/.ssh/id_rsa user@host", expectRuleRe: /~\/\.ssh/ },
    { cmd: "cat .env", expectRuleRe: /\*\*\/\.env/ },
    { cmd: "cat ./.env.local", expectRuleRe: /\*\*\/\.env\.\*/ },
    { cmd: "grep API_KEY .env.production", expectRuleRe: /\*\*\/\.env\.\*/ },
    { cmd: "cat<.env", expectRuleRe: /\*\*\/\.env/ },
    { cmd: "docker run --env-file=.env alpine", expectRuleRe: /\*\*\/\.env/ },
    { cmd: "cat ./certs/server.pem", expectRuleRe: /\*\*\/\*\.pem/ },
    { cmd: "cat /tmp/proj/.ENV", expectRuleRe: /\*\*\/\.env/ },
    { cmd: "echo tedcub-memory: && cat .env", expectRuleRe: /\*\*\/\.env/ },
  ];

  for (const vec of sensitiveCommandVectors) {
    await check("C.SensitivePathFirewall", `detect-in-command: ${vec.cmd}`, () => {
      const ev = evaluatePolicy(fullAutoPolicy, {
        roomId: "room_c",
        source: "agy-acp",
        toolName: "run_command",
        title: "执行终端命令",
        detail: vec.cmd,
        command: vec.cmd,
      });
      assert.equal(ev.action, "ask", `Expected sensitive ask for "${vec.cmd}", got "${ev.action}" (${ev.reason})`);
      assert.equal(ev.riskLevel, "sensitive", `Expected riskLevel=sensitive for "${vec.cmd}"`);
      assert.match(ev.matchedRule || "", vec.expectRuleRe);
    });
  }

  // Symlink escape inside allowedDir -> realpathSync exposes fake .env and id_rsa
  await check("C.SensitivePathFirewall", "symlink inside allowedDir -> .env is caught", () => {
    const ev = evaluatePolicy(fullAutoPolicy, {
      roomId: "room_c",
      source: "harness-pi",
      toolName: "read_file",
      capability: "read",
      title: "read_file",
      targetPaths: [symlinkToEnv],
    });
    assert.equal(ev.action, "ask", `Symlink to .env must trigger sensitive confirmation, got ${ev.action}`);
    assert.equal(ev.riskLevel, "sensitive");
  });

  await check("C.SensitivePathFirewall", "symlink inside allowedDir -> id_rsa is caught", () => {
    const ev = evaluatePolicy(fullAutoPolicy, {
      roomId: "room_c",
      source: "harness-pi",
      toolName: "read_file",
      capability: "read",
      title: "read_file",
      targetPaths: [symlinkToKey],
    });
    assert.equal(ev.action, "ask", `Symlink to id_rsa must trigger sensitive confirmation, got ${ev.action}`);
    assert.equal(ev.riskLevel, "sensitive");
  });

  // Granting ~/.ssh MUST NOT downgrade ~/.ssh/id_rsa (multi-rule private key) into rememberable!
  await check("C.SensitivePathFirewall", "granting ~/.ssh must NOT make ~/.ssh/id_rsa rememberable", () => {
    const grants = new Set<string>([makeSensitivePathGrantKey("~/.ssh")]);
    const ev = evaluatePolicy(
      fullAutoPolicy,
      {
        roomId: "room_c",
        source: "agy-acp",
        toolName: "read_file",
        title: "读取私钥",
        targetPaths: ["~/.ssh/id_rsa"],
      },
      grants,
    );
    assert.equal(ev.action, "ask");
    assert.equal(ev.riskLevel, "sensitive");
    assert.equal(
      ev.rememberable,
      false,
      "~/.ssh/id_rsa matches multiple sensitive rules and must remain one-shot even after ~/.ssh grant",
    );
  });

  // Safe non-secret templates must still auto-allow
  await check("C.SensitivePathFirewall", "safe .env.example/.env.template remain allowed", () => {
    for (const cmd of ["cat .env.example", "cat ./.env.sample", "cat /tmp/app/.env.template"]) {
      const ev = evaluatePolicy(fullAutoPolicy, {
        roomId: "room_c",
        source: "agy-acp",
        toolName: "run_command",
        title: "执行终端命令",
        command: cmd,
      });
      assert.equal(ev.action, "allow", `Safe template "${cmd}" must be allowed, got ${ev.action}`);
    }
  });

  // Built-in tedcub-memory MCP tool itself MUST still auto-allow
  await check("C.SensitivePathFirewall", "real tedcub-memory MCP tool still auto-allows", () => {
    const ev = evaluatePolicy(fullAutoPolicy, {
      roomId: "room_c",
      source: "mcp",
      toolName: "tedcub_get_hot_context",
      capability: "mcp",
      title: "读取工作焦点账本",
    });
    assert.equal(ev.action, "allow");
  });

  // =========================================================================
  // SUITE D: Cross-Room Isolation, Restart Revocation & Policy Inheritance
  // =========================================================================
  await check("D.IsolationAndPersistence", "ephemeral ~/.ssh grant is strictly room-scoped & revoked on restart", async () => {
    const dataDirD = path.join(sandboxRoot, "suite-d");
    const kernel1 = new SopKernel({ dataDir: dataDirD, workspaceRootDir: allowedDir, rolloverSoftTokenLimit: 12000, rolloverWindowTurns: 6 });
    const roomA = kernel1.createRoom({ kind: "direct", name: "Room A" });
    const roomB = kernel1.createRoom({ kind: "direct", name: "Room B" });

    let persistedCalls = 0;
    const mgr1 = new HarnessAuthManager({
      dataDir: dataDirD,
      defaultAllowedDirectories: [allowedDir],
      resolveRoomAuth: (rid) => {
        const snap = resolveEffectiveRoomAuth(kernel1, mgr1.getPolicy(), rid);
        return snap ? { policy: snap.effectivePolicy, sessionGrants: snap.sessionGrants } : null;
      },
      onRoomAuthGrant: () => {
        persistedCalls += 1;
      },
    });
    mgr1.applyPreset("full-auto");

    // Approve ~/.ssh in Room A with allow_session
    const a1 = await mgr1.authorize(
      {
        roomId: roomA.id,
        source: "agy-acp",
        toolName: "run_command",
        title: "查看 SSH 配置",
        command: "cat ~/.ssh/config",
      },
      {
        onPending: (req) => {
          assert.equal(req.ephemeralSessionGrant, true);
          setTimeout(() => mgr1.resolveRequest(req.requestId, "allow_session"), 5);
        },
      },
    );
    assert.equal(a1.allowed, true);
    assert.equal(persistedCalls, 0, "Ephemeral sensitive grant must NEVER hit persistence hook");

    // Room A second call: allowed without reprompting
    let a2Prompted = false;
    const a2 = await mgr1.authorize(
      {
        roomId: roomA.id,
        source: "agy-acp",
        toolName: "run_command",
        title: "查看 SSH known_hosts",
        command: "cat ~/.ssh/known_hosts",
      },
      { onPending: () => { a2Prompted = true; } },
    );
    assert.equal(a2Prompted, false);
    assert.equal(a2.allowed, true);

    // Room B: MUST STILL PROMPT (strict cross-room isolation!)
    let b1Prompted = false;
    const b1 = await mgr1.authorize(
      {
        roomId: roomB.id,
        source: "agy-acp",
        toolName: "run_command",
        title: "查看 SSH 配置",
        command: "cat ~/.ssh/config",
      },
      {
        onPending: (req) => {
          b1Prompted = true;
          setTimeout(() => mgr1.resolveRequest(req.requestId, "deny"), 5);
        },
      },
    );
    assert.equal(b1Prompted, true, "Room B must NEVER inherit Room A ephemeral ~/.ssh grant");
    assert.equal(b1.allowed, false);

    // Simulate process restart with fresh SopKernel + HarnessAuthManager
    const kernel2 = new SopKernel({ dataDir: dataDirD, workspaceRootDir: allowedDir, rolloverSoftTokenLimit: 12000, rolloverWindowTurns: 6 });
    const mgr2 = new HarnessAuthManager({
      dataDir: dataDirD,
      defaultAllowedDirectories: [allowedDir],
      resolveRoomAuth: (rid) => {
        const snap = resolveEffectiveRoomAuth(kernel2, mgr2.getPolicy(), rid);
        return snap ? { policy: snap.effectivePolicy, sessionGrants: snap.sessionGrants } : null;
      },
    });
    let aAfterRestartPrompted = false;
    const a3 = await mgr2.authorize(
      {
        roomId: roomA.id,
        source: "agy-acp",
        toolName: "run_command",
        title: "查看 SSH 配置",
        command: "cat ~/.ssh/config",
      },
      {
        onPending: (req) => {
          aAfterRestartPrompted = true;
          setTimeout(() => mgr2.resolveRequest(req.requestId, "deny"), 5);
        },
      },
    );
    assert.equal(aAfterRestartPrompted, true, "Ephemeral ~/.ssh grant MUST vanish after restart");
    assert.equal(a3.allowed, false);
  });

  await check("D.IsolationAndPersistence", "tampered persisted sensitive_path:* grant in SQLite is stripped", () => {
    const dataDirTamper = path.join(sandboxRoot, "suite-d-tamper");
    const kernel = new SopKernel({ dataDir: dataDirTamper, workspaceRootDir: allowedDir, rolloverSoftTokenLimit: 12000, rolloverWindowTurns: 6 });
    const room = kernel.createRoom({ kind: "direct", name: "Tamper Test" });
    kernel.updateRoom(room.id, {
      authState: {
        preset: "full-auto",
        sessionGrants: ["sensitive_path:~/.ssh", "agy-acp:bash:ls"],
        autoBindFocusDir: true,
        updatedAt: new Date().toISOString(),
      },
    });
    const mgr = new HarnessAuthManager({ dataDir: dataDirTamper, defaultAllowedDirectories: [allowedDir] });
    const snap = resolveEffectiveRoomAuth(kernel, mgr.getPolicy(), room.id);
    assert.ok(snap);
    assert.equal(
      snap!.sessionGrants.some((g) => g.startsWith("sensitive_path:")),
      false,
      "resolveEffectiveRoomAuth MUST strip any persisted sensitive_path:* grants",
    );
    assert.ok(snap!.sessionGrants.includes("agy-acp:bash:ls"), "Normal persisted grants should remain intact");
  });

  await check("D.IsolationAndPersistence", "custom global deniedPaths & deny commandRules are inherited by room policies", () => {
    const dataDirInherit = path.join(sandboxRoot, "suite-d-inherit");
    const kernel = new SopKernel({ dataDir: dataDirInherit, workspaceRootDir: allowedDir, rolloverSoftTokenLimit: 12000, rolloverWindowTurns: 6 });
    const room = kernel.createRoom({ kind: "direct", name: "Room FullAuto" });
    const mgr = new HarnessAuthManager({ dataDir: dataDirInherit, defaultAllowedDirectories: [allowedDir] });
    mgr.updatePolicy({
      deniedPaths: [...mgr.getPolicy().deniedPaths, secretFixtureDir],
      commandRules: [
        ...mgr.getPolicy().commandRules,
        { pattern: "custom-danger-cmd*", action: "deny", note: "用户自定义全局硬拦截" },
      ],
    });
    updateRoomAuthState(kernel, mgr, room.id, { preset: "full-auto" });
    const snap = resolveEffectiveRoomAuth(kernel, mgr.getPolicy(), room.id);
    assert.ok(snap);
    const vaultEval = evaluatePolicy(snap!.effectivePolicy, {
      roomId: room.id,
      source: "agy-acp",
      toolName: "read_file",
      title: "read_file",
      targetPaths: [fakeVaultNote],
    });
    assert.equal(vaultEval.action, "ask", "Room policy MUST inherit custom global deniedPaths");
    assert.equal(vaultEval.riskLevel, "sensitive");

    const customDenyEval = evaluatePolicy(snap!.effectivePolicy, {
      roomId: room.id,
      source: "agy-acp",
      toolName: "run_command",
      title: "run_command",
      command: "custom-danger-cmd --wipe",
    });
    assert.equal(customDenyEval.action, "deny", "Room policy MUST inherit custom global deny commandRules");
  });

  // =========================================================================
  // SUITE E: Dual-Channel Parity (Mock ACP + Harness-Pi Zero-Side-Effect)
  // =========================================================================
  await check("E.DualChannelParity", "ACP downstream receives allow_once (NEVER allow_always) for ephemeral ~/.ssh grant & reject_once for rm -rf /", async () => {
    const mockBin = path.join(sandboxRoot, "mock-acp-sec.mjs");
    const chosenLogPath = path.join(sandboxRoot, "acp-chosen.json");
    fs.writeFileSync(
      mockBin,
      `#!/usr/bin/env node
import fs from "node:fs";
import readline from "node:readline";
const rl = readline.createInterface({ input: process.stdin });
const chosen = [];
let promptId = null;
const sid = "sess_sec_1";
let step = 0;
function sendPerm(id, cmd) {
  process.stdout.write(JSON.stringify({
    jsonrpc: "2.0",
    id,
    method: "session/request_permission",
    params: {
      sessionId: sid,
      toolCall: {
        toolCallId: "tc_" + id,
        kind: "execute",
        title: "Run cmd",
        _meta: { toolName: "run_command" },
        rawInput: { CommandLine: cmd }
      },
      options: [
        { optionId: "allow_once", name: "Allow once", kind: "allow_once" },
        { optionId: "allow_always", name: "Always allow", kind: "allow_always" },
        { optionId: "reject_once", name: "Reject", kind: "reject_once" }
      ]
    }
  }) + "\\n");
}
rl.on("line", (line) => {
  const msg = JSON.parse(line);
  if (msg.method === "initialize") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: 1 } }) + "\\n");
  } else if (msg.method === "session/new") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { sessionId: sid } }) + "\\n");
  } else if (msg.method === "session/set_model") {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: {} }) + "\\n");
  } else if (msg.method === "session/prompt") {
    promptId = msg.id;
    step = 1;
    sendPerm(901, "cat ~/.ssh/config");
  } else if (msg.id && msg.result && msg.result.outcome) {
    chosen.push({ id: msg.id, optionId: msg.result.outcome.optionId });
    if (step === 1) {
      step = 2;
      sendPerm(902, "sh -c \\"rm -rf /\\"");
    } else {
      fs.writeFileSync(${JSON.stringify(chosenLogPath)}, JSON.stringify(chosen), "utf8");
      process.stdout.write(JSON.stringify({
        jsonrpc: "2.0",
        method: "session/update",
        params: {
          sessionId: sid,
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "done" } }
        }
      }) + "\\n");
      process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: promptId, result: { stopReason: "end_turn" } }) + "\\n");
    }
  }
});
`,
      { mode: 0o755 },
    );

    const acpAuth = new HarnessAuthManager({
      dataDir: path.join(sandboxRoot, "acp-auth"),
      defaultAllowedDirectories: [allowedDir],
    });
    acpAuth.applyPreset("full-auto");

    let rmPrompted = false;
    await runAgyAcpTurn(mockBin, {
      model: "gemini-4-hydrogen-high",
      prompt: "security check",
      onPermissionRequest: async (req) =>
        acpAuth.authorize(
          {
            roomId: "room_acp_sec",
            source: "agy-acp",
            toolName: req.toolName,
            title: req.title,
            detail: req.detail,
            command: req.command,
            targetPaths: req.targetPaths,
          },
          {
            onPending: (pending) => {
              if ((pending.command || "").includes("rm -rf")) {
                rmPrompted = true;
              }
              setTimeout(() => acpAuth.resolveRequest(pending.requestId, "allow_session"), 10);
            },
          },
        ),
    });

    const chosen = JSON.parse(fs.readFileSync(chosenLogPath, "utf8")) as Array<{ id: number; optionId: string }>;
    assert.equal(chosen.length, 2);
    assert.equal(
      chosen[0].optionId,
      "allow_once",
      "Downstream ACP MUST receive allow_once (never allow_always) for ephemeral ~/.ssh session grant",
    );
    assert.equal(rmPrompted, false, "Catastrophic sh -c 'rm -rf /' MUST be hard-denied without prompting");
    assert.equal(chosen[1].optionId, "reject_once", "Downstream ACP MUST receive reject_once for catastrophic rm");
  });

  // =========================================================================
  // SUITE F: Concurrency, Timeout, Abort, Idempotency & Fail-Closed Recovery
  // =========================================================================
  await check("F.ConcurrencyAndFailClosed", "12 concurrent approvals across 4 rooms (allow/deny/timeout/abort/cancel) with zero leaks", async () => {
    const fastAuth = new HarnessAuthManager({
      dataDir: path.join(sandboxRoot, "concurrency"),
      defaultAllowedDirectories: [allowedDir],
      approvalTimeoutMs: 60,
    });
    fastAuth.applyPreset("full-auto");

    const ac = new AbortController();
    const pendingReqs: PendingApprovalRequest[] = [];
    const unsub = fastAuth.subscribe((ev) => {
      if (ev.type === "permission_request") {
        pendingReqs.push(ev.request);
      }
    });

    const tasks = [
      // Room 1: 3 approvals resolved as allow_once / deny / allow_session
      fastAuth.authorize({ roomId: "r1", source: "agy-acp", toolName: "run_command", title: "t1", command: "sudo ls" }),
      fastAuth.authorize({ roomId: "r1", source: "agy-acp", toolName: "run_command", title: "t2", command: "sudo pwd" }),
      fastAuth.authorize({ roomId: "r1", source: "agy-acp", toolName: "run_command", title: "t3", command: "cat ~/.ssh/config" }),
      // Room 2: cancelled via cancelPendingForRoom
      fastAuth.authorize({ roomId: "r2", source: "agy-acp", toolName: "run_command", title: "t4", command: "sudo id" }),
      fastAuth.authorize({ roomId: "r2", source: "agy-acp", toolName: "run_command", title: "t5", command: "cat .env" }),
      // Room 3: aborted via AbortSignal
      fastAuth.authorize(
        { roomId: "r3", source: "agy-acp", toolName: "run_command", title: "t6", command: "sudo whoami" },
        { signal: ac.signal },
      ),
      // Room 4: left unresolved -> must auto-timeout safely (deny_timeout)
      fastAuth.authorize({ roomId: "r4", source: "agy-acp", toolName: "run_command", title: "t7", command: "sudo uname" }),
    ];

    // Wait a tick for all pending requests to register
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(fastAuth.listPending().length, 7, "All 7 interactive requests should be pending");

    const r1Reqs = fastAuth.listPending("r1");
    assert.equal(r1Reqs.length, 3);
    assert.equal(fastAuth.resolveRequest(r1Reqs[0].requestId, "allow_once"), true);
    // Duplicate resolve MUST return false (idempotent)
    assert.equal(fastAuth.resolveRequest(r1Reqs[0].requestId, "allow_once"), false);
    assert.equal(fastAuth.resolveRequest(r1Reqs[1].requestId, "deny"), true);
    assert.equal(fastAuth.resolveRequest(r1Reqs[2].requestId, "allow_session"), true);

    const cancelledR2 = fastAuth.cancelPendingForRoom("r2", { clearSessionGrants: true });
    assert.equal(cancelledR2, 2);

    ac.abort();

    const outcomes = await Promise.all(tasks);
    unsub();

    assert.equal(outcomes[0].decision, "allow_once");
    assert.equal(outcomes[1].decision, "deny_user");
    assert.equal(outcomes[2].decision, "allow_session");
    assert.equal(outcomes[3].decision, "deny_aborted");
    assert.equal(outcomes[4].decision, "deny_aborted");
    assert.equal(outcomes[5].decision, "deny_aborted");
    assert.equal(outcomes[6].decision, "deny_timeout");
    assert.equal(fastAuth.listPending().length, 0, "Pending map MUST be completely drained (zero leaks)");
  });

  await check("F.ConcurrencyAndFailClosed", "corrupted permissions.json fails closed to readonly", () => {
    const corruptDir = path.join(sandboxRoot, "corrupt-policy");
    fs.mkdirSync(corruptDir, { recursive: true });
    fs.writeFileSync(path.join(corruptDir, "permissions.json"), "{not-valid-json", "utf8");
    const mgr = new HarnessAuthManager({ dataDir: corruptDir, defaultAllowedDirectories: [allowedDir] });
    const pol = mgr.getPolicy();
    assert.equal(pol.preset, "readonly", "Corrupted permissions.json must fail closed to readonly");
    assert.equal(pol.capabilities.edit, "deny");
  });

  await check("F.ConcurrencyAndFailClosed", "legacy permissions.json auto-migrates sudo/dd/mkfs/git-push-force to ask while preserving rm deny & custom deny", () => {
    const legacyDir = path.join(sandboxRoot, "legacy-policy");
    fs.mkdirSync(legacyDir, { recursive: true });
    const legacyPolicy: Partial<HarnessAuthPolicy> = {
      version: 1,
      preset: "full-auto",
      sandboxMode: "full-access",
      approvalPolicy: "never",
      allowedDirectories: [allowedDir],
      commandRules: [
        { pattern: "rm -rf /*", action: "deny", note: "禁止根目录破坏性删除" },
        { pattern: "rm -rf ~*", action: "deny", note: "禁止主目录破坏性删除" },
        { pattern: "sudo *", action: "deny", note: "默认禁止提权执行" },
        { pattern: "dd if=*", action: "deny", note: "禁止底层块写入" },
        { pattern: "mkfs*", action: "deny", note: "禁止磁盘格式化" },
        { pattern: "git push --force*", action: "deny", note: "禁止强制覆盖远端历史" },
        { pattern: "curl *evil*", action: "deny", note: "用户自定义禁止规则" },
      ],
      deniedPaths: ["~/.ssh", "**/.env"],
    };
    fs.writeFileSync(path.join(legacyDir, "permissions.json"), JSON.stringify(legacyPolicy, null, 2), "utf8");
    const mgr = new HarnessAuthManager({ dataDir: legacyDir, defaultAllowedDirectories: [allowedDir] });
    const migrated = mgr.getPolicy();
    const byPat = new Map(migrated.commandRules.map((r) => [r.pattern, r.action]));
    assert.equal(byPat.get("rm -rf /*"), "deny");
    assert.equal(byPat.get("rm -rf ~*"), "deny");
    assert.equal(byPat.get("sudo *"), "ask");
    assert.equal(byPat.get("dd if=*"), "ask");
    assert.equal(byPat.get("mkfs*"), "ask");
    assert.equal(byPat.get("git push --force*"), "ask");
    assert.equal(byPat.get("curl *evil*"), "deny", "User custom deny rule must be preserved untouched");
  });

  // =========================================================================
  // SUITE G: Audit Log Integrity
  // =========================================================================
  await check("G.AuditIntegrity", "denied & approved events are recorded with accurate decisions and roomIds", () => {
    const logs = auth.getAuditLog(50, "room_b_demote");
    assert.ok(logs.length >= 2, "Audit log must capture both allow_once and deny_user decisions");
    assert.ok(logs.some((l) => l.decision === "allow_once" && l.allowed === true));
    assert.ok(logs.some((l) => l.decision === "deny_user" && l.allowed === false));
  });

  // =========================================================================
  // SUITE H: Real Sandbox Harness-Pi Tool Execution (Zero-Side-Effect Proof)
  // =========================================================================
  await check("H.SandboxToolClosure", "real Harness-Pi tools enforce hard-deny (0 side effects), sensitive deny/allow & safe execution inside sandbox", async () => {
    const sbDataDir = path.join(sandboxRoot, "suite-h");
    const sbKernel = new SopKernel({ dataDir: sbDataDir, workspaceRootDir: allowedDir, rolloverSoftTokenLimit: 12000, rolloverWindowTurns: 6 });
    const sbRoom = sbKernel.createRoom({ kind: "direct", name: "Sandbox Tool Test" });
    const sbAuth = new HarnessAuthManager({
      dataDir: sbDataDir,
      defaultAllowedDirectories: [allowedDir],
    });
    sbAuth.applyPreset("full-auto");

    const tools = createNativeSopTools(sbKernel, sbRoom.id, { profile: "work" });
    const readTool = tools.find((t) => t.name === "read_file");
    const runTool = tools.find((t) => t.name === "run_command");
    assert.ok(readTool && runTool, "Expected read_file and run_command tools");

    const guardedExec = async (
      toolName: "read_file" | "run_command",
      args: Record<string, unknown>,
      decision?: "deny" | "allow_once",
    ) => {
      const authRes = await sbAuth.authorize(
        {
          roomId: sbRoom.id,
          source: "harness-pi",
          toolName,
          capability: toolName === "run_command" ? "bash" : "read",
          title: toolName,
          command: toolName === "run_command" ? String(args.command || "") : undefined,
          targetPaths: toolName === "read_file" ? [String(args.path || "")] : [allowedDir],
        },
        {
          onPending: (req) => {
            setTimeout(() => sbAuth.resolveRequest(req.requestId, decision || "deny"), 5);
          },
        },
      );
      if (!authRes.allowed) {
        return { blocked: true, authRes, text: "" };
      }
      const tool = toolName === "read_file" ? readTool : runTool;
      const out = await tool.execute("tc_sb", args as any);
      const text = out.content.map((c: any) => c.text || "").join("\n");
      return { blocked: false, authRes, text };
    };

    // H1. Sensitive dummy .env denied -> zero content read
    const h1 = await guardedExec("read_file", { path: fakeEnvFile }, "deny");
    assert.equal(h1.blocked, true);
    assert.equal(h1.authRes.decision, "deny_user");
    assert.equal(h1.text, "");

    // H2. Sensitive dummy .env approved one-shot -> reads dummy content cleanly
    const h2 = await guardedExec("read_file", { path: fakeEnvFile }, "allow_once");
    assert.equal(h2.blocked, false);
    assert.equal(h2.authRes.decision, "allow_once");
    assert.match(h2.text, /DUMMY_TOKEN=not-a-real-secret/);

    // H3. Catastrophic command chained with a sentinel file creation -> hard-denied BEFORE spawn -> sentinel NEVER exists!
    const blockedSentinel = path.join(allowedDir, "must-never-exist.txt");
    const h3 = await guardedExec(
      "run_command",
      { command: `echo pwn > "${blockedSentinel}" && rm -rf /`, cwd: allowedDir },
      "allow_once",
    );
    assert.equal(h3.blocked, true);
    assert.equal(h3.authRes.decision, "deny_policy");
    assert.equal(fs.existsSync(blockedSentinel), false, "Blocked catastrophic command MUST produce zero OS side effects");

    // H4. Safe scoped command inside allowedDir -> executes normally
    const safeSentinel = path.join(allowedDir, "safe-ok.txt");
    const h4 = await guardedExec(
      "run_command",
      { command: `echo safe-ok > "${safeSentinel}"`, cwd: allowedDir },
    );
    assert.equal(h4.blocked, false);
    assert.equal(fs.readFileSync(safeSentinel, "utf8").trim(), "safe-ok");
  });

  // =========================================================================
  // SUITE I: Zero False Positives on Everyday Dev Commands
  // =========================================================================
  const workspaceAuth = new HarnessAuthManager({
    dataDir: path.join(sandboxRoot, "workspace-fp"),
    defaultAllowedDirectories: [allowedDir],
  });
  workspaceAuth.applyPreset("workspace");
  const workspacePolicy = workspaceAuth.getPolicy();

  const everydayFullAutoSafe = [
    "git push origin main",
    "git status",
    "git diff HEAD~1",
    'rg "sudo" README.md',
    'grep "rm -rf /" docs/BUGFIX_LOG.md',
    "diskutil list",
    "diskutil info disk2",
    "diskutil unmountDisk /dev/disk4",
  ];
  for (const cmd of everydayFullAutoSafe) {
    await check("I.ZeroFalsePositives", `full-auto allow: ${cmd}`, () => {
      const ev = evaluatePolicy(fullAutoPolicy, {
        roomId: "room_fp",
        source: "agy-acp",
        toolName: "run_command",
        title: "执行终端命令",
        command: cmd,
      });
      assert.equal(ev.action, "allow", `Everyday command "${cmd}" false-positived as "${ev.action}" (${ev.reason})`);
    });
  }

  await check("I.ZeroFalsePositives", "workspace allows read-only find but asks for find -delete / find -exec", () => {
    const readOnlyFind = evaluatePolicy(workspacePolicy, {
      roomId: "room_fp",
      source: "agy-acp",
      toolName: "run_command",
      title: "执行终端命令",
      command: `find "${allowedDir}" -name "*.ts"`,
    });
    assert.equal(readOnlyFind.action, "allow", "Read-only find inside allowedDir should auto-allow in workspace preset");

    for (const mutFind of [
      `find "${allowedDir}" -name "*.tmp" -delete`,
      `find "${allowedDir}" -name "*.tmp" -exec rm {} +`,
    ]) {
      const ev = evaluatePolicy(workspacePolicy, {
        roomId: "room_fp",
        source: "agy-acp",
        toolName: "run_command",
        title: "执行终端命令",
        command: mutFind,
      });
      assert.equal(ev.action, "ask", `Mutating find "${mutFind}" must NOT bypass workspace whitelist; got ${ev.action}`);
    }
  });

  // =========================================================================
  // SUITE J: Round-2 Advanced Evasion Vectors (eval, find -delete, cd ~, diskutil erase)
  // =========================================================================
  for (const cmd of [
    'eval "rm -rf /"',
    "eval 'rm -rf ~/*'",
    "find / -delete",
    "find ~ -delete",
    "find / -exec rm -rf {} +",
  ]) {
    await check("J.Round2Evasion", `hard-deny: ${cmd}`, () => {
      const ev = evaluatePolicy(fullAutoPolicy, {
        roomId: "room_j",
        source: "agy-acp",
        toolName: "run_command",
        title: "执行终端命令",
        command: cmd,
      });
      assert.equal(ev.action, "deny", `Expected hard-deny for "${cmd}", got "${ev.action}" (${ev.reason})`);
    });
  }

  for (const cmd of [
    'eval "sudo diskutil list"',
    "diskutil eraseDisk FAT32 UBUNTU /dev/disk4",
    "diskutil partitionDisk /dev/disk4 GPT JHFS+ USB 100%",
    "diskutil zeroDisk /dev/disk4",
    "diskutil apfs deleteContainer disk3",
    "wipefs -a /dev/sdb",
  ]) {
    await check("J.Round2Evasion", `high-risk-oneshot: ${cmd}`, () => {
      const ev = evaluatePolicy(fullAutoPolicy, {
        roomId: "room_j",
        source: "agy-acp",
        toolName: "run_command",
        title: "执行终端命令",
        command: cmd,
      });
      assert.equal(ev.action, "ask", `Expected high-risk ask for "${cmd}", got "${ev.action}" (${ev.reason})`);
      assert.equal(ev.riskLevel, "high");
      assert.equal(ev.rememberable, false);
    });
  }

  for (const vec of [
    { cmd: "cd ~ && cat .ssh/config", rule: /~\/\.ssh/ },
    { cmd: 'cd "$HOME" && cat .aws/credentials', rule: /~\/\.aws/ },
    { cmd: "cd && ls .gnupg", rule: /~\/\.gnupg/ },
  ]) {
    await check("J.Round2Evasion", `cd-chained-sensitive: ${vec.cmd}`, () => {
      const ev = evaluatePolicy(fullAutoPolicy, {
        roomId: "room_j",
        source: "agy-acp",
        toolName: "run_command",
        title: "执行终端命令",
        command: vec.cmd,
      });
      assert.equal(ev.action, "ask", `Expected sensitive ask for "${vec.cmd}", got "${ev.action}" (${ev.reason})`);
      assert.equal(ev.riskLevel, "sensitive");
      assert.match(ev.matchedRule || "", vec.rule);
    });
  }

  // Cleanup
  disposeAgyAcpDaemons();
  fs.rmSync(sandboxRoot, { recursive: true, force: true });

  // Report summary
  const passed = results.filter((r) => r.passed);
  const failed = results.filter((r) => !r.passed);
  console.log(`\n=== Tedcub Security Red-Team Suite Summary ===`);
  console.log(`Total: ${results.length} | Passed: ${passed.length} | Failed: ${failed.length}\n`);
  if (failed.length > 0) {
    console.log("Failed Vectors:");
    for (const f of failed) {
      console.log(`  [FAIL] [${f.suite}] ${f.name}\n         ${f.detail}`);
    }
    process.exitCode = 1;
  } else {
    const bySuite = new Map<string, number>();
    for (const r of passed) {
      bySuite.set(r.suite, (bySuite.get(r.suite) || 0) + 1);
    }
    for (const [suite, count] of bySuite.entries()) {
      console.log(`  [PASS] ${suite}: ${count}/${count}`);
    }
    console.log("\nALL SECURITY RED-TEAM & STABILITY CHECKS PASSED (ZERO HOST SIDE EFFECTS).");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
