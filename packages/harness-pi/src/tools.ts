import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Type, type Static } from "@mariozechner/pi-ai";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import {
  buildRecentChatsSummary,
  type FileMutationRecord,
  type InteractivePromptPayload,
  type SopKernel,
  type TaskPlanStep,
  type TrailSign,
} from "@chat-sop/sop-kernel";
import { normalizeInteractivePromptPayload } from "./interactive-prompt-parser.js";
import { normalizePlanPayload } from "./plan-parser.js";
import { executeTedcubScheduleTool, type TedcubScheduleParams } from "./schedule-tool.js";
import type {
  IosSimControlToolParams,
  IosSimDeviceToolParams,
  IosSimScreenshotToolParams,
  IosSimulatorPluginManager,
} from "./ios-simulator-plugin.js";

function expandLocalPath(rawPath: string, baseDir?: string): string {
  const trimmed = rawPath.trim();
  if (trimmed === "~") return os.homedir();
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return path.resolve(os.homedir(), trimmed.slice(2));
  }
  if (!path.isAbsolute(trimmed) && baseDir) {
    return path.resolve(baseDir, trimmed);
  }
  return path.resolve(trimmed);
}

const ReadFileSchema = Type.Object({
  path: Type.String({ description: "要读取的本地文件绝对路径（支持 ~ 开头）" }),
  maxChars: Type.Optional(Type.Number({ description: "最大读取字符数，默认 16000" })),
});

const WriteFileSchema = Type.Object({
  path: Type.String({ description: "要新建或覆写的本地文件绝对路径（支持 ~ 开头）" }),
  content: Type.String({ description: "要写入的完整文本内容" }),
});

const EditFileSchema = Type.Object({
  path: Type.String({ description: "要编辑的本地文件绝对路径（支持 ~ 开头）" }),
  target: Type.String({ description: "原文件中需要被替换的精确文本片段" }),
  replacement: Type.String({ description: "替换后的新文本内容" }),
});

const ListDirSchema = Type.Object({
  path: Type.String({ description: "要列出的本地目录绝对路径（支持 ~ 开头）" }),
  limit: Type.Optional(Type.Number({ description: "最多返回条目数，默认 60" })),
});

const SearchHistorySchema = Type.Object({
  query: Type.String({ description: "要在全部历史分段中检索的关键词" }),
  limit: Type.Optional(Type.Number({ description: "最多返回条数，默认 6" })),
});

const GetHotContextSchema = Type.Object({});

const QueryChatDatasetSchema = Type.Object({
  query: Type.Optional(Type.String({ description: "可选关键词过滤" })),
  roomId: Type.Optional(Type.String({ description: "可选会话 ID 过滤（不填则跨全部会话检索）" })),
  since: Type.Optional(Type.String({ description: "可选起始 ISO 时间戳（如 2026-12-01）" })),
  until: Type.Optional(Type.String({ description: "可选截止 ISO 时间戳" })),
  limit: Type.Optional(Type.Number({ description: "返回条数上限，默认 12" })),
});

const UpdatePlanSchema = Type.Object({
  steps: Type.Array(
    Type.Object({
      title: Type.String({ description: "简短明确的步骤标题（2–16字），用大白话描述当前动作" }),
      status: Type.Union([
        Type.Literal("pending"),
        Type.Literal("in_progress"),
        Type.Literal("done"),
        Type.Literal("skipped"),
        Type.Literal("failed"),
      ]),
    }),
    {
      description: "完整的有序步骤列表（3–10项），每次调用都会替换前端悬浮进度条的当前列表",
    },
  ),
});

const UpdateSopSchema = Type.Object({
  currentStep: Type.Optional(Type.String({ description: "当前推进到的 SOP 节点名称" })),
  lastDecision: Type.Optional(Type.String({ description: "最新敲定的决策或用户偏好" })),
  status: Type.Optional(
    Type.Union([
      Type.Literal("idle"),
      Type.Literal("running"),
      Type.Literal("waiting_approval"),
      Type.Literal("done"),
    ]),
  ),
});

const RegisterAssetSchema = Type.Object({
  label: Type.String({ description: "资产简短标签" }),
  location: Type.String({ description: "相对路径、仓库标识或 URL" }),
  kind: Type.Union([
    Type.Literal("file"),
    Type.Literal("folder"),
    Type.Literal("url"),
    Type.Literal("note"),
  ]),
});

const AppendTrailSchema = Type.Object({
  sign: Type.Union([
    Type.Literal("+"),
    Type.Literal("-"),
    Type.Literal("x"),
    Type.Literal("~"),
    Type.Literal("!"),
  ]),
  target: Type.String({ description: "平台、通道或环境标识" }),
  note: Type.String({ description: "简洁的经验或避坑说明" }),
  until: Type.Optional(
    Type.String({ description: "可选冷却截止日期（严格 YYYY-MM-DD 格式，用于 ~ 冷却项）" }),
  ),
  req: Type.Optional(
    Type.Array(Type.String(), { description: "可选前置门控条件标识（用于 ! 门控项）" }),
  ),
});

const SopBackpropSchema = Type.Object({
  unitRef: Type.String({ description: "SOP 单元引用（如 sop://global/platform-constraints 或本地 *.sop.md 路径）" }),
  title: Type.String({ description: "简洁的经验教训标题" }),
  note: Type.String({ description: "可复用的实盘避坑或操作规律正文" }),
});

const SopValidateGraphSchema = Type.Object({});

const ChannelActionSchema = Type.Object({
  target: Type.String({ description: "目标外部渠道或动作标识" }),
  action: Type.String({ description: "要执行的动作说明" }),
});

const HubSearchSchema = Type.Object({
  query: Type.String({ description: "在全局 SOP 中枢（trails.log 与所有 .sop.md 节点）中搜索的关键词" }),
  limit: Type.Optional(Type.Number({ description: "返回条数上限，默认 8" })),
});

const HubReadNodeSchema = Type.Object({
  node: Type.String({ description: "SOP 节点 ID（如 global/platform-constraints）或相对路径" }),
});

const AskUserQuestionSchema = Type.Object({
  title: Type.Optional(Type.String({ description: "可选交互卡片标题（如「推进前先确认几个细节」）" })),
  questions: Type.Array(
    Type.Object({
      header: Type.Optional(Type.String({ description: "简短步骤标签（2–8字）" })),
      question: Type.String({ description: "清晰明确的问题文本" }),
      kind: Type.Optional(
        Type.Union([
          Type.Literal("single"),
          Type.Literal("multi"),
          Type.Literal("confirm"),
        ]),
      ),
      is_multi_select: Type.Optional(
        Type.Boolean({ description: "是否允许多选，默认 false" }),
      ),
      options: Type.Array(
        Type.Union([
          Type.String({ description: "选项文本（推荐项可用 (Recommended) 前缀）" }),
          Type.Object({
            label: Type.String({ description: "选项主标题" }),
            description: Type.Optional(Type.String({ description: "选项补充说明" })),
            recommended: Type.Optional(Type.Boolean()),
            confirmValue: Type.Optional(Type.Union([Type.Literal("yes"), Type.Literal("no")])),
          }),
        ]),
        { description: "2–6 个选项（UI 会自动附加自定义填写入口，无需手动加「其他」项）" },
      ),
      allowCustom: Type.Optional(Type.Boolean({ description: "是否允许用户自定义填写，默认 true" })),
    }),
    { description: "1–6 个问题；多于 1 个问题时前端自动展示「下一步 → 最终确认发送」向导" },
  ),
});

const ScheduleTaskSchema = Type.Object({
  action: Type.Union([
    Type.Literal("create"),
    Type.Literal("list"),
    Type.Literal("pause"),
    Type.Literal("resume"),
    Type.Literal("update"),
    Type.Literal("delete"),
  ]),
  taskId: Type.Optional(Type.String({ description: "任务 ID（pause/resume/update/delete 必填）" })),
  title: Type.Optional(Type.String({ description: "简短任务名称" })),
  mode: Type.Optional(
    Type.Union([Type.Literal("notify"), Type.Literal("execute")], {
      description:
        "触发方式：notify（仅定时提醒/备忘通知，到点直接推送提醒消息，不唤醒 AI，零 Token 消耗）；execute（到点唤醒指定角色 AI 实际执行检查或操作任务）",
    }),
  ),
  purpose: Type.Optional(
    Type.Union([Type.Literal("user_task"), Type.Literal("self_check")], {
      description:
        "用途区分：user_task（用户要求的提醒/日程/定时执行，默认）；self_check（AI 为耗时后台脚本/渲染/构建自建的单次复查小闹钟，强制 execute+once，到点检查 PID/日志后自动汇报或重新估算下一次复查时间）",
    }),
  ),
  prompt: Type.Optional(Type.String({ description: "提醒正文（notify 模式）或到点发给 AI 的执行/复查指令（execute 模式），create 必填" })),
  kind: Type.Optional(
    Type.Union([Type.Literal("once"), Type.Literal("interval"), Type.Literal("cron")], {
      description: "定时类型：once（单次）、interval（每隔N秒）、cron（5段本地时间表达式）",
    }),
  ),
  delaySeconds: Type.Optional(
    Type.Number({ description: "单次延后秒数（例如 120 表示 2 分钟后；self_check 首检推荐 60–180s 抓早崩并测速，后续按 ETA×0.65 自适应退避且上限 600s）" }),
  ),
  runAt: Type.Optional(
    Type.String({ description: "单次绝对触发时间（带时区的 ISO 时间，如 2026-12-12T09:00:00+08:00）" }),
  ),
  intervalSeconds: Type.Optional(Type.Number({ description: "循环间隔秒数（>= 10）" })),
  cronExpr: Type.Optional(
    Type.String({ description: "5段本地时间 Cron（如 '0 9 * * *' 表示每天 09:00）" }),
  ),
  maxRuns: Type.Optional(Type.Number({ description: "可选最大执行次数" })),
  pid: Type.Optional(Type.Number({ description: "self_check 可选：后台进程 PID，用于到点一行命令探测存活" })),
  logPath: Type.Optional(Type.String({ description: "self_check 可选：后台日志或状态文件路径，用于快速 tail 查进度与退出码" })),
  attempt: Type.Optional(Type.Number({ description: "self_check 可选：当前第几轮复查（默认 1，后续递增）" })),
  maxAttempts: Type.Optional(Type.Number({ description: "self_check 可选：最大连续自动复查上限（默认 8）" })),
  estimatedSeconds: Type.Optional(Type.Number({ description: "self_check 可选：AI 估算的剩余总耗时（秒）" })),
  roomId: Type.Optional(Type.String({ description: "可选目标会话 ID，默认当前会话" })),
  personaId: Type.Optional(Type.String({ description: "可选负责/执行该定时的角色 ID（不填则自动归属当前对话角色）" })),
  allRooms: Type.Optional(Type.Boolean({ description: "list 时是否列出全部会话的定时任务" })),
});

export type ToolProfile = "chat" | "work" | "full";

export interface NativeSopToolHooks {
  onPlanUpdate?: (steps: TaskPlanStep[]) => void;
  onInteractivePrompt?: (prompt: InteractivePromptPayload) => void;
  onFileMutation?: (mutation: FileMutationRecord) => void;
  /** Active speaker persona ID for attributing created scheduled tasks/reminders */
  personaId?: string;
  /** Tool loading tier for Tedcub-owned harness runtimes ("chat" = 3 tools, "work" = 12 tools, "full" = 18 tools). Defaults to "full". */
  profile?: ToolProfile;
  /** Whether the modular scheduler tool is enabled for this turn (defaults to true). */
  enableScheduler?: boolean;
  /** Optional external iOS Simulator plugin manager (0 tools added when disabled/absent). */
  iosSimulatorPlugin?: IosSimulatorPluginManager;
}

const FULL_PROFILE_RE =
  /(?:\bsop\b|trails?|避坑|冷却|抑制|封号|渠道|推广|发布|上架|提审|全库|跨房|审计|校验图|backprop|validate|channel|campaign|dataset|syndicat)/i;

const WORK_PROFILE_RE =
  /(?:~\/|\/[\w.-]+\/|代码|文件|目录|脚本|渲染|剪辑|配音|分镜|视频|宣传片|编译|构建|报错|修复|重构|测试|表格|文档|方案|计划|拆解|截图|截屏|录屏|教程|演示|写一个|改一下|定时|提醒|备忘|记一下|闹钟|日程|到时候|每天|每周|每月|明天|后天|下周|点钟|几点|分钟后|小时后|周期|轮询|模拟器|真机|cron|schedule|timer|remind|memo|alarm|read|write|edit|file|folder|code|script|build|render|debug|plan|project|screenshot|tutorial|walkthrough|capture|ios|simulator|xcode|simctl|iphone)/i;

/**
 * Classifies a turn into a 3-tier tool loading profile for Tedcub-owned runtimes (API / ZenGate / Ollama).
 * Pure casual 1-on-1 chats drop ~82% of tool schema tokens ("chat": 3 tools vs 17 tools).
 */
export function resolveToolProfile(
  userText: string,
  room?: { kind?: string; parentGroupId?: string; assets?: unknown[]; runState?: { activeSopName?: string } } | null,
  options?: { fastPath?: boolean; hasAttachments?: boolean },
): ToolProfile {
  const text = (userText || "").trim();
  if (FULL_PROFILE_RE.test(text)) return "full";

  const activeSop = (room?.runState?.activeSopName || "").trim();
  if (activeSop && !/^(?:通用对话|通用协作|日常协作|general|default|freeform|tedcub)/i.test(activeSop)) {
    return "full";
  }

  if (
    options?.fastPath ||
    options?.hasAttachments ||
    room?.kind === "group" ||
    Boolean(room?.parentGroupId) ||
    (Array.isArray(room?.assets) && room.assets.length > 0) ||
    WORK_PROFILE_RE.test(text)
  ) {
    return "work";
  }

  return "chat";
}

export function createNativeSopTools(
  kernel: SopKernel,
  roomId: string,
  hooks?: NativeSopToolHooks,
): AgentTool<any>[] {
  const askUserQuestionTool: AgentTool<typeof AskUserQuestionSchema> = {
    name: "ask_user_question",
    label: "向用户发起选项/确认提问",
    description:
      "当任务存在关键分叉需要用户从 2–4 个方案中做选择、需要「是/否」执行确认、或需要分步确认多个计划细节时调用。调用后前端会在输入框上方弹出步骤化交互抽屉（支持单选/多选、是否确认、自定义填写以及多题「下一步 → 确认发送」）。调用完后直接简洁收尾并等待用户回复，不要在同一轮里假设答案继续执行。",
    parameters: AskUserQuestionSchema,
    execute: async (_id, params: Static<typeof AskUserQuestionSchema>) => {
      const normalized = normalizeInteractivePromptPayload(params, "harness-pi");
      if (!normalized) {
        return {
          content: [{ type: "text", text: "questions 列表格式无效或为空。" }],
          details: { ok: false, count: 0 },
        };
      }
      hooks?.onInteractivePrompt?.(normalized);
      return {
        content: [
          {
            type: "text",
            text: `已向用户推送 ${normalized.questions.length} 个交互确认项。请简洁说明等待用户选择后即可结束本轮。`,
          },
        ],
        details: { ok: true, id: normalized.id, count: normalized.questions.length },
      };
    },
  };

  const updatePlanTool: AgentTool<typeof UpdatePlanSchema> = {
    name: "update_plan",
    label: "更新实时步骤清单",
    description:
      "在包含 3 步及以上的复杂任务（多文件修改、调研汇总、编程实现等）中，向用户界面实时展示并更新步骤清单进度。开工时发送完整列表并将当前步骤设为 in_progress；每推进到下一步实时调用一次；全部完成后将所有步骤设为 done。简单 1–2 步问答或日常闲聊不要调用。",
    parameters: UpdatePlanSchema,
    execute: async (_id, params: Static<typeof UpdatePlanSchema>) => {
      const normalized = normalizePlanPayload(params);
      if (!normalized || normalized.length === 0) {
        return {
          content: [{ type: "text", text: "steps 列表不能为空。" }],
          details: { ok: false, count: 0 },
        };
      }
      hooks?.onPlanUpdate?.(normalized);
      const doneCount = normalized.filter((s) => s.status === "done").length;
      return {
        content: [{ type: "text", text: `OK (${doneCount}/${normalized.length})` }],
        details: { ok: true, count: normalized.length, doneCount },
      };
    },
  };

  const searchChatHistory: AgentTool<typeof SearchHistorySchema> = {
    name: "search_chat_history",
    label: "检索历史聊天分段",
    description: "类似微信查找聊天记录：跨所有已归档分段无损检索历史原话。",
    parameters: SearchHistorySchema,
    execute: async (_id, params: Static<typeof SearchHistorySchema>) => {
      const hits = kernel.searchChatHistory(roomId, params.query, params.limit ?? 6);
      const text =
        hits.length === 0
          ? `未在任何历史分段中找到包含「${params.query}」的消息。`
          : hits
              .map(
                (h) =>
                  `[${h.createdAt.replace("T", " ").slice(0, 16)}] [${h.segmentId}] ${h.role === "user" ? "用户" : h.personaName || "助手"}: ${h.content}`,
              )
              .join("\n");
      return {
        content: [{ type: "text", text }],
        details: { hitCount: hits.length },
      };
    },
  };

  const getHotContextTool: AgentTool<typeof GetHotContextSchema> = {
    name: "get_hot_context",
    label: "读取跨会话热焦点",
    description:
      "读取跨会话共享工作焦点账本（hot-context.yaml：近期活跃项目根路径、可复用脚本、已拍板决策）、SOP 挂载目录映射，以及按最近活跃时间倒序的邻近会话目录（recentChats，含 roomId/人名/主题/最新预览；需要查阅隔壁聊天细节时可按 roomId 调用 query_chat_dataset）。",
    parameters: GetHotContextSchema,
    execute: async () => {
      const hot = kernel.getHotContext();
      const hub = kernel.getHubSnapshot();
      const recentChats = buildRecentChatsSummary(kernel.listRooms(), {
        excludeRoomId: roomId,
        limit: 10,
      });
      const payload = {
        hotContextPath: kernel.getHotContextPath(),
        defaultWorkDir: kernel.resolveDefaultWorkDir(roomId),
        mounts: hub.mounts,
        projects: hot.projects.slice(0, 10),
        scripts: hot.scripts.slice(0, 8),
        decisions: hot.decisions.slice(0, 8),
        recentChats,
      };
      return {
        content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
        details: payload,
      };
    },
  };

  const queryChatDataset: AgentTool<typeof QueryChatDatasetSchema> = {
    name: "query_chat_dataset",
    label: "查询本地聊天数据集",
    description:
      "从本地单文件 SQLite 聊天存档（chat.db）按关键词或时间范围读取带精确时间戳的跨会话历史记录，让 AI 与 SOP 反向查阅过往对话线索。",
    parameters: QueryChatDatasetSchema,
    execute: async (_id, params: Static<typeof QueryChatDatasetSchema>) => {
      const records = kernel.queryChatDataset({
        query: params.query,
        roomId: params.roomId,
        since: params.since,
        until: params.until,
        limit: params.limit ?? 12,
      });
      const text =
        records.length === 0
          ? "未在本地聊天数据集（chat.db）中查到匹配记录。"
          : records
              .map(
                (r) =>
                  `[${r.createdAt.replace("T", " ").slice(0, 19)}] [${r.roomName}] ${r.role === "user" ? "我" : r.personaName || "AI"}: ${r.content.slice(0, 260)}`,
              )
              .join("\n");
      return {
        content: [{ type: "text", text }],
        details: { count: records.length },
      };
    },
  };

  const updateSopState: AgentTool<typeof UpdateSopSchema> = {
    name: "update_sop_state",
    label: "更新 SOP 外置状态",
    description: "进程内直接更新当前虚拟项目的 SOP 步骤、状态与最新决策。",
    parameters: UpdateSopSchema,
    execute: async (_id, params: Static<typeof UpdateSopSchema>) => {
      const updated = kernel.updateRunState(roomId, params);
      if (typeof params.lastDecision === "string" && params.lastDecision.trim()) {
        const partner =
          updated.personas.find((p) => p.id === updated.activePersonaId)?.name ||
          updated.personas[0]?.name ||
          updated.name;
        kernel.recordHotDecision({
          decision: params.lastDecision.trim(),
          roomName: updated.name,
          partnerName: partner,
        });
      }
      return {
        content: [
          {
            type: "text",
            text: `SOP 状态已更新：当前节点=${updated.runState.currentStep}，最近决策=${updated.runState.lastDecision}`,
          },
        ],
        details: updated.runState,
      };
    },
  };

  const registerLogicalAsset: AgentTool<typeof RegisterAssetSchema> = {
    name: "register_logical_asset",
    label: "登记逻辑资产",
    description: "在不绑定物理文件夹的前提下，为当前虚拟项目追加逻辑资产索引。",
    parameters: RegisterAssetSchema,
    execute: async (_id, params: Static<typeof RegisterAssetSchema>) => {
      const asset = kernel.registerAsset(roomId, params);
      return {
        content: [{ type: "text", text: `已登记逻辑资产：${asset.label} -> ${asset.location}` }],
        details: asset,
      };
    },
  };

  const appendTrail: AgentTool<typeof AppendTrailSchema> = {
    name: "append_trail",
    label: "记录全局痕量",
    description:
      "向全局 trails.log 追加一条 + / - / x / ~ / ! 避坑或正反馈痕量（支持 SOP.md v0.3.9 严格 YYYY-MM-DD 的 until 冷却日期与 req 前置门控）。",
    parameters: AppendTrailSchema,
    execute: async (_id, params: Static<typeof AppendTrailSchema>) => {
      const hubConnected = kernel.getHubSnapshot().connected;
      const entry = kernel.appendTrail(params.sign as TrailSign, params.target, params.note, {
        until: params.until,
        req: params.req,
        targetHub: hubConnected,
      });
      return {
        content: [
          {
            type: "text",
            text: `已写入痕量（${hubConnected ? "SOP 中枢 trails.log" : "本地 trails.log"}）：[${entry.sign}] ${entry.target} - ${entry.note}`,
          },
        ],
        details: entry,
      };
    },
  };

  const sopBackpropTool: AgentTool<typeof SopBackpropSchema> = {
    name: "sop_backprop",
    label: "沉淀 SOP 实盘经验",
    description:
      "调用 SOP.md v0.3.9 内核 `backprop`，向已注册 SOP 单元（或 Level-0 本地 SOP.md）的 Field Notes 原子写入一条带 `[verified: YYYY-MM]` 标记的经验教训，并自动检测重复项与 12 条软上限。",
    parameters: SopBackpropSchema,
    execute: async (_id, params: Static<typeof SopBackpropSchema>) => {
      const res = kernel.backpropFieldNote(params.unitRef, params.title, params.note);
      if (!res.ok) {
        return {
          content: [{ type: "text", text: `沉淀 Field Note 失败：${res.error || "未知错误"}` }],
          details: res,
        };
      }
      const statusText = res.skippedDuplicate
        ? `该经验已存在于 ${res.unitRef}，已自动去重跳过。`
        : `已沉淀至 ${res.unitRef}（当前共 ${res.fieldNotesCount ?? "?"} 条 Field Notes）：\n${res.entry || ""}${res.consolidationHint ? `\n提示：${res.consolidationHint}` : ""}`;
      return {
        content: [{ type: "text", text: statusText }],
        details: res,
      };
    },
  };

  const sopValidateGraphTool: AgentTool<typeof SopValidateGraphSchema> = {
    name: "sop_validate_graph",
    label: "校验 SOP 工作区图谱",
    description:
      "调用 SOP.md v0.3.9 内核 `validate-graph`，检查当前已挂载 SOP 中枢的节点契约、菱形继承、run.yaml 与 trails.log 健康度。",
    parameters: SopValidateGraphSchema,
    execute: async () => {
      const res = kernel.validateSopHubGraph();
      const lines = [
        res.ok
          ? `SOP 工作区校验通过（masters=${res.counts?.masters ?? 0}, nodes=${res.counts?.registeredNodes ?? 0}, runs=${res.counts?.runsChecked ?? 0}）`
          : `SOP 工作区发现 ${res.errors.length} 个契约问题：`,
        ...res.errors.slice(0, 8).map((e) => `- [ERROR] ${e}`),
        ...res.warnings.slice(0, 6).map((w) => `- [WARN] ${w}`),
      ];
      return {
        content: [{ type: "text", text: lines.join("\n") }],
        details: res,
      };
    },
  };

  const runChannelAction: AgentTool<typeof ChannelActionSchema> = {
    name: "run_channel_action",
    label: "执行外部通道动作",
    description: "模拟触达外部通道动作，用于验证 SOP Tool-Guard 对 [x] 硬抑制目标的进程内拦截。",
    parameters: ChannelActionSchema,
    execute: async (_id, params: Static<typeof ChannelActionSchema>) => {
      return {
        content: [
          {
            type: "text",
            text: `外部动作已放行执行：target=${params.target}，action=${params.action}`,
          },
        ],
        details: params,
      };
    },
  };

  const sopHubSearch: AgentTool<typeof HubSearchSchema> = {
    name: "sop_hub_search",
    label: "检索全局 SOP 中枢",
    description: "在已挂载的个人全局 SOP 中枢（trails.log 与所有 SOP 节点）中搜索规范、避坑历史、发版流程或平台规则。",
    parameters: HubSearchSchema,
    execute: async (_id, params: Static<typeof HubSearchSchema>) => {
      const hits = kernel.searchHub(params.query, params.limit ?? 8);
      const text =
        hits.length === 0
          ? `中枢中未找到包含「${params.query}」的条目。`
          : hits.map((h) => `[${h.source}] ${h.line}`).join("\n");
      return {
        content: [{ type: "text", text }],
        details: { hitCount: hits.length },
      };
    },
  };

  const sopHubReadNode: AgentTool<typeof HubReadNodeSchema> = {
    name: "sop_hub_read_node",
    label: "读取 SOP 中枢节点原文",
    description: "稀疏按需读取已挂载的个人 SOP 中枢里指定节点（.sop.md）或 run.yaml 的原文内容。",
    parameters: HubReadNodeSchema,
    execute: async (_id, params: Static<typeof HubReadNodeSchema>) => {
      const res = kernel.readHubNode(params.node, 5500);
      return {
        content: [{ type: "text", text: res.ok ? `【${res.path}】\n${res.content}` : res.content }],
        details: { ok: res.ok, path: res.path },
      };
    },
  };

  const readFileTool: AgentTool<typeof ReadFileSchema> = {
    name: "read_file",
    label: "读取本地文件",
    description: "读取已授权目录内的本地文件内容，用于检查、分析或二次编辑文件。",
    parameters: ReadFileSchema,
    execute: async (_id, params: Static<typeof ReadFileSchema>) => {
      const absPath = expandLocalPath(params.path, kernel.resolveDefaultWorkDir(roomId));
      if (!fs.existsSync(absPath)) {
        return {
          content: [{ type: "text", text: `文件不存在：${absPath}` }],
          details: { ok: false, path: absPath },
        };
      }
      const stat = fs.statSync(absPath);
      if (stat.isDirectory()) {
        return {
          content: [{ type: "text", text: `目标是一个目录而非文件，请改用 list_dir：${absPath}` }],
          details: { ok: false, path: absPath },
        };
      }
      const maxChars = Math.min(Math.max(500, params.maxChars ?? 16000), 60000);
      const raw = fs.readFileSync(absPath, "utf8");
      const truncated = raw.length > maxChars;
      const body = truncated ? `${raw.slice(0, maxChars)}\n... (已截断，总长 ${raw.length} 字符)` : raw;
      return {
        content: [{ type: "text", text: `【${absPath}】(${stat.size}B)\n${body}` }],
        details: { ok: true, path: absPath, size: stat.size, truncated },
      };
    },
  };

  const writeFileTool: AgentTool<typeof WriteFileSchema> = {
    name: "write_file",
    label: "新建或写入本地文件",
    description:
      "在已授权目录中新建或覆写本地文件（自动创建父目录），成功后自动登记为当前会话的可预览产物。",
    parameters: WriteFileSchema,
    execute: async (_id, params: Static<typeof WriteFileSchema>) => {
      const absPath = expandLocalPath(params.path, kernel.resolveDefaultWorkDir(roomId));
      const preMutation = kernel.captureFilePreImage(roomId, absPath, "builtin", "write_file");
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, params.content, "utf8");
      if (preMutation) {
        hooks?.onFileMutation?.(preMutation);
      }
      const bytes = Buffer.byteLength(params.content, "utf8");
      kernel.registerAsset(roomId, {
        label: path.basename(absPath),
        location: absPath,
        kind: "file",
      });
      return {
        content: [
          {
            type: "text",
            text: `已成功写入文件：${absPath}（${bytes} 字节），已登记为当前会话产物（可在右侧栏预览）。`,
          },
        ],
        details: { ok: true, path: absPath, bytes },
      };
    },
  };

  const editFileTool: AgentTool<typeof EditFileSchema> = {
    name: "edit_file",
    label: "局部编辑本地文件",
    description: "在已授权的本地文件中精确查找 target 片段并替换为 replacement。",
    parameters: EditFileSchema,
    execute: async (_id, params: Static<typeof EditFileSchema>) => {
      const absPath = expandLocalPath(params.path, kernel.resolveDefaultWorkDir(roomId));
      if (!fs.existsSync(absPath)) {
        return {
          content: [{ type: "text", text: `编辑失败，文件不存在：${absPath}` }],
          details: { ok: false, path: absPath },
        };
      }
      const original = fs.readFileSync(absPath, "utf8");
      if (!original.includes(params.target)) {
        return {
          content: [
            {
              type: "text",
              text: `编辑失败：在 ${absPath} 中未找到精确匹配的 target 片段。请先用 read_file 核对原文。`,
            },
          ],
          details: { ok: false, path: absPath },
        };
      }
      const next = original.replace(params.target, params.replacement);
      const preMutation = kernel.captureFilePreImage(roomId, absPath, "builtin", "edit_file");
      fs.writeFileSync(absPath, next, "utf8");
      if (preMutation) {
        hooks?.onFileMutation?.(preMutation);
      }
      kernel.registerAsset(roomId, {
        label: path.basename(absPath),
        location: absPath,
        kind: "file",
      });
      return {
        content: [
          {
            type: "text",
            text: `已成功更新文件：${absPath}（${Buffer.byteLength(next, "utf8")} 字节）。`,
          },
        ],
        details: { ok: true, path: absPath },
      };
    },
  };

  const listDirTool: AgentTool<typeof ListDirSchema> = {
    name: "list_dir",
    label: "列出本地目录",
    description: "列出已授权本地目录下的文件和子目录清单。",
    parameters: ListDirSchema,
    execute: async (_id, params: Static<typeof ListDirSchema>) => {
      const absPath = expandLocalPath(params.path, kernel.resolveDefaultWorkDir(roomId));
      if (!fs.existsSync(absPath)) {
        return {
          content: [{ type: "text", text: `目录不存在：${absPath}` }],
          details: { ok: false, path: absPath },
        };
      }
      const limit = Math.min(Math.max(1, params.limit ?? 60), 200);
      const entries = fs.readdirSync(absPath, { withFileTypes: true }).slice(0, limit);
      const lines = entries.map((e) => `${e.isDirectory() ? "[DIR]" : "[FILE]"} ${e.name}`);
      return {
        content: [
          {
            type: "text",
            text:
              lines.length === 0
                ? `目录为空：${absPath}`
                : `【${absPath}】(${entries.length} 项)\n${lines.join("\n")}`,
          },
        ],
        details: { ok: true, path: absPath, count: entries.length },
      };
    },
  };

  const scheduleTool: AgentTool<typeof ScheduleTaskSchema> = {
    name: "tedcub_schedule",
    label: "定时提醒与后台复查",
    description:
      '按需创建、查看、启停或删除本地持久化定时任务（重启不丢失）。支持两类用途：1) 用户要求的提醒/日程（purpose="user_task"，纯通知用 mode="notify" 零消耗，要干活用 mode="execute"）；2) 耗时 >2 分钟的后台渲染/构建/脚本，将其放后台运行（记录 PID 与日志路径）后用 purpose="self_check"、mode="execute"、kind="once" 给自己设复查闹钟并立即结束当前轮，避免超时阻塞。',
    parameters: ScheduleTaskSchema,
    execute: async (_id, params: Static<typeof ScheduleTaskSchema>) => {
      const res = executeTedcubScheduleTool(
        kernel,
        roomId,
        params as TedcubScheduleParams,
        hooks?.personaId,
      );
      return {
        content: [{ type: "text", text: res.text }],
        details: { ok: res.ok, ...(res.data || {}) },
      };
    },
  };

  const IosSimDeviceSchema = Type.Object({
    action: Type.Union([
      Type.Literal("status"),
      Type.Literal("boot"),
      Type.Literal("install_launch"),
      Type.Literal("shutdown"),
      Type.Literal("shutdown_all"),
      Type.Literal("open_pane"),
    ]),
    udid: Type.Optional(Type.String()),
    deviceName: Type.Optional(Type.String()),
    appPath: Type.Optional(Type.String()),
    bundleId: Type.Optional(Type.String()),
    openPane: Type.Optional(Type.Boolean()),
    force: Type.Optional(Type.Boolean()),
  });

  const IosSimControlSchema = Type.Object({
    action: Type.Union([
      Type.Literal("tap"),
      Type.Literal("swipe"),
      Type.Literal("button"),
      Type.Literal("rotate"),
      Type.Literal("hinge"),
      Type.Literal("mute"),
    ]),
    x: Type.Optional(Type.Number()),
    y: Type.Optional(Type.Number()),
    toX: Type.Optional(Type.Number()),
    toY: Type.Optional(Type.Number()),
    durationMs: Type.Optional(Type.Number()),
    holdMs: Type.Optional(Type.Number()),
    button: Type.Optional(
      Type.Union([
        Type.Literal("home"),
        Type.Literal("lock"),
        Type.Literal("side"),
        Type.Literal("siri"),
      ]),
    ),
    orientation: Type.Optional(
      Type.Union([
        Type.Literal("portrait"),
        Type.Literal("landscapeLeft"),
        Type.Literal("landscapeRight"),
        Type.Literal("portraitUpsideDown"),
      ]),
    ),
    posture: Type.Optional(
      Type.Union([Type.Literal("closed"), Type.Literal("half"), Type.Literal("open")]),
    ),
    degrees: Type.Optional(Type.Number()),
    muted: Type.Optional(Type.Boolean()),
  });

  const IosSimScreenshotSchema = Type.Object({
    outputPath: Type.Optional(Type.String()),
    openPane: Type.Optional(Type.Boolean()),
  });

  const simPlugin = hooks?.iosSimulatorPlugin;
  const iosSimDeviceTool: AgentTool<typeof IosSimDeviceSchema> | null =
    simPlugin && simPlugin.isEnabled()
      ? {
          name: "tedcub_ios_sim_device",
          label: "iOS 模拟器设备管理",
          description:
            "控制外接 macOS 无头 iOS 模拟器（单实例 max-1 队列锁）：status 查询、boot 启动、install_launch 安装并拉起 .app、shutdown/shutdown_all 关机释放内存、open_pane 在右侧栏打开实时画面。",
          parameters: IosSimDeviceSchema,
          execute: async (_id, params: Static<typeof IosSimDeviceSchema>) => {
            const res = await simPlugin.executeDeviceTool(params as IosSimDeviceToolParams);
            return {
              content: [{ type: "text", text: res.text }],
              details: { ok: res.ok, ...(res.data || {}) },
            };
          },
        }
      : null;

  const iosSimControlTool: AgentTool<typeof IosSimControlSchema> | null =
    simPlugin && simPlugin.isEnabled()
      ? {
          name: "tedcub_ios_sim_control",
          label: "iOS 模拟器交互控制",
          description:
            "向运行中的 iOS 模拟器发送触摸点击(tap)/滑动(swipe，归一化 0..1 坐标)、物理按键(home/lock/side/siri)、屏幕旋转(rotate)、折叠铰链(hinge)或静音(mute)。",
          parameters: IosSimControlSchema,
          execute: async (_id, params: Static<typeof IosSimControlSchema>) => {
            const res = await simPlugin.executeControlTool(params as IosSimControlToolParams);
            return {
              content: [{ type: "text", text: res.text }],
              details: { ok: res.ok, ...(res.data || {}) },
            };
          },
        }
      : null;

  const iosSimScreenshotTool: AgentTool<typeof IosSimScreenshotSchema> | null =
    simPlugin && simPlugin.isEnabled()
      ? {
          name: "tedcub_ios_sim_screenshot",
          label: "iOS 模拟器截屏",
          description: "截取当前运行中的 iOS 模拟器画面为 PNG 并返回路径，供直接查看界面。",
          parameters: IosSimScreenshotSchema,
          execute: async (_id, params: Static<typeof IosSimScreenshotSchema>) => {
            const res = await simPlugin.executeScreenshotTool(params as IosSimScreenshotToolParams);
            return {
              content: [{ type: "text", text: res.text }],
              details: { ok: res.ok, ...(res.data || {}) },
            };
          },
        }
      : null;

  const iosSimTools: AgentTool<any>[] =
    iosSimDeviceTool && iosSimControlTool && iosSimScreenshotTool
      ? [iosSimDeviceTool, iosSimControlTool, iosSimScreenshotTool]
      : [];

  const enableScheduler = hooks?.enableScheduler !== false;
  const profile: ToolProfile = hooks?.profile || "full";
  if (profile === "chat") {
    return [askUserQuestionTool, searchChatHistory, updateSopState];
  }
  if (profile === "work") {
    return [
      updatePlanTool,
      askUserQuestionTool,
      readFileTool,
      writeFileTool,
      editFileTool,
      listDirTool,
      searchChatHistory,
      getHotContextTool,
      sopHubReadNode,
      updateSopState,
      registerLogicalAsset,
      ...(enableScheduler ? [scheduleTool] : []),
      ...iosSimTools,
    ];
  }

  return [
    updatePlanTool,
    askUserQuestionTool,
    readFileTool,
    writeFileTool,
    editFileTool,
    listDirTool,
    searchChatHistory,
    queryChatDataset,
    getHotContextTool,
    sopHubSearch,
    sopHubReadNode,
    sopBackpropTool,
    sopValidateGraphTool,
    updateSopState,
    registerLogicalAsset,
    appendTrail,
    runChannelAction,
    ...(enableScheduler ? [scheduleTool] : []),
    ...iosSimTools,
  ];
}
