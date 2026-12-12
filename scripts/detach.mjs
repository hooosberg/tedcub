#!/usr/bin/env node
// Tedcub 长任务脱离启动器（零依赖、跨平台）。
//
// 为什么需要它：agy 守护进程在一轮结束约 75 秒后会被回收，回收时按进程组整组终止；
// 用 `nohup cmd &` 起的后台构建/渲染与守护进程同组，会被一起杀掉（日志没有结束标记）。
// macOS 没有 `setsid` 命令，这里用 Node 的 `detached: true`（POSIX 下即 setsid）
// 让长任务进入独立会话，彻底脱离 agy 的进程组。
//
// 用法：
//   node <prototype>/scripts/detach.mjs [--log <file>] [--cwd <dir>] -- <command> [args...]
// 输出一行 JSON：{"pid":123,"logPath":"...","exitMarker":"__TEDCUB_EXIT:<code>__"}
// 任务结束时会在日志末尾追加 `__TEDCUB_EXIT:<code>__`，可配合
// tedcub_schedule(purpose="self_check", pid, logPath) 复查。
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const argv = process.argv.slice(2);
let logPath = "";
let cwd = process.cwd();
const sep = argv.indexOf("--");
const opts = sep >= 0 ? argv.slice(0, sep) : [];
const cmd = sep >= 0 ? argv.slice(sep + 1) : argv;
for (let i = 0; i < opts.length; i += 1) {
  if (opts[i] === "--log") logPath = opts[++i] || "";
  else if (opts[i] === "--cwd") cwd = opts[++i] || cwd;
}
if (cmd.length === 0) {
  console.error("usage: detach.mjs [--log <file>] [--cwd <dir>] -- <command> [args...]");
  process.exit(2);
}
if (!logPath) {
  logPath = path.join(os.tmpdir(), `tedcub-job-${Date.now()}.log`);
}
logPath = path.resolve(logPath);
fs.mkdirSync(path.dirname(logPath), { recursive: true });

// 用 shell 包一层：保证命令结束后一定写入退出哨兵，便于 self_check 0-token 判定。
const quoted = cmd.map((a) => (process.platform === "win32" ? `"${a.replace(/"/g, '\\"')}"` : `'${a.replace(/'/g, `'\\''`)}'`)).join(" ");
const script =
  process.platform === "win32"
    ? `${quoted} & echo __TEDCUB_EXIT:%ERRORLEVEL%__`
    : `${quoted}; echo "__TEDCUB_EXIT:$?__"`;
const out = fs.openSync(logPath, "a");
const child = spawn(process.platform === "win32" ? "cmd.exe" : "/bin/sh", process.platform === "win32" ? ["/d", "/s", "/c", script] : ["-c", script], {
  cwd,
  detached: true,
  stdio: ["ignore", out, out],
  windowsHide: true,
});
child.unref();
console.log(JSON.stringify({ pid: child.pid, logPath, exitMarker: "__TEDCUB_EXIT:<code>__" }));
