import type { Persona, RoomSquadState, SquadTaskNodeStatus } from "@chat-sop/sop-kernel";
import type { TurnContextContribution, TurnContextPlugin, TurnContextPluginInput } from "./types.js";

export const SQUAD_DELEGATE_MARKER = "<!-- tedcub:squad-delegate -->";

const SQUAD_INTENT_RE =
  /(?:建群|拉群|拉人|拉进群|请.*进群|请出群|移出|移除.*(?:成员|搭档|角色)|踢出|不需要.*(?:了|参与)|分派|分工|分线|派单|拆解.*(?:角色|任务|工种|项目)|捏几[个位]|几[个位](?:角色|搭档|人)|安排.*(?:人|角色|搭档)|组建.*(?:班子|团队|协作|群)|多角色|子代理|子任务|\[规划分线班子\]|\b(?:(?:create|form|build|make|start|spin\s+up|assemble)\s+(?:a\s+)?(?:[\w-]+\s+){0,2}(?:group|squad|team)|bring\s+in\s+(?:[\w-]+\s+){0,2}(?:specialists?|members?|roles?)|invite\s+.*to\s+(?:the\s+)?group|remove\s+.*from\s+(?:the\s+)?group|dismiss\s+.*(?:member|role|agent)|kick\s+.*from|sub-?agents?|delegate\s+to|assign\s+tasks?|split\s+(?:this|the)\s+(?:task|work|project)\s+(?:across|into|between))\b)/i;

const COMPLEX_GROUP_AUTONOMY_RE =
  /(?:帮我规划|统筹|牵头|安排一下|怎么推进|谁来做|需要哪些人|需要拉谁|一起推进|project\s+plan|coordinate|who\s+should\s+(?:handle|join)|plan\s+(?:this|the)\s+launch|multi-?step)/i;

function formatStatusLabel(status: SquadTaskNodeStatus, isZh: boolean): string {
  switch (status) {
    case "done":
      return isZh ? "已完成" : "done";
    case "running":
      return isZh ? "处理中" : "working";
    case "paused":
      return isZh ? "已暂停" : "paused";
    case "skipped":
      return isZh ? "已跳过" : "skipped";
    case "error":
      return isZh ? "异常" : "error";
    default:
      return isZh ? "待命" : "pending";
  }
}

function formatPhaseLabel(phase: RoomSquadState["phase"], isZh: boolean): string {
  switch (phase) {
    case "assembling":
      return isZh ? "组建中" : "assembling";
    case "dispatching":
      return isZh ? "推进中" : "dispatching";
    case "summarizing":
      return isZh ? "汇总收尾中" : "summarizing";
    case "paused":
      return isZh ? "已暂停（等待你合并调整或继续）" : "paused (awaiting merge/resume)";
    case "done":
      return isZh ? "本轮已完成（可追加增量任务）" : "completed (ready for follow-up)";
    case "error":
      return isZh ? "执行异常（可重新派单）" : "error (ready to replan)";
    default:
      return isZh ? "待命" : "idle";
  }
}

function buildLiveTaskMapSnapshot(
  squadState: RoomSquadState | undefined,
  roomPersonas: Persona[],
  activePersonaId: string,
  sharedBrief: string | undefined,
  isZh: boolean,
): string {
  const lines: string[] = [];
  if (squadState && squadState.nodes.length > 0) {
    lines.push(
      isZh
        ? "=== 当前群任务脑图状态（真实进度，合并新需求时以此为准） ==="
        : "=== Current Group Task Map State (Authoritative Checkpoint) ===",
    );
    lines.push(
      isZh
        ? `主任务：${squadState.projectTitle}`
        : `Project: ${squadState.projectTitle}`,
    );
    lines.push(
      isZh
        ? `当前主目标：${squadState.mainBrief || sharedBrief || squadState.projectTitle}`
        : `Current Main Brief: ${squadState.mainBrief || sharedBrief || squadState.projectTitle}`,
    );
    lines.push(
      isZh
        ? `当前阶段：${formatPhaseLabel(squadState.phase, true)}${squadState.pausedMemberName ? `（停在 ${squadState.pausedMemberName}）` : ""}`
        : `Current Phase: ${formatPhaseLabel(squadState.phase, false)}${squadState.pausedMemberName ? ` (paused at ${squadState.pausedMemberName})` : ""}`,
    );
    if (squadState.pendingFollowUps && squadState.pendingFollowUps.length > 0) {
      lines.push(
        isZh
          ? `中途追加的新需求：${squadState.pendingFollowUps.slice(-3).join("；")}`
          : `Appended mid-flight requirements: ${squadState.pendingFollowUps.slice(-3).join("; ")}`,
      );
    }
    lines.push(isZh ? "现有成员节点：" : "Existing Member Nodes:");
    for (const n of squadState.nodes) {
      const tag = formatStatusLabel(n.status, isZh);
      const summary = n.replySummary ? ` | ${isZh ? "已产出" : "output"}: ${n.replySummary.slice(0, 80)}` : "";
      lines.push(`- [${tag}] ${n.name}（${n.role}）：${n.task.slice(0, 120)}${summary}`);
    }
    return lines.join("\n");
  }

  // Fallback when squad group exists (with delegates) but squadState has not been synced yet
  const teamMembers = roomPersonas.filter(
    (p) => p.id !== activePersonaId && !p.id.startsWith("persona_host_"),
  );
  if (teamMembers.length === 0) return "";
  lines.push(
    isZh
      ? "=== 当前群已有协作班底（优先沿用现有结构，勿重复捏人） ==="
      : "=== Existing Group Roster (Reuse structure; do not duplicate roles) ===",
  );
  if (sharedBrief?.trim()) {
    lines.push(isZh ? `当前主目标：${sharedBrief.trim()}` : `Current Main Brief: ${sharedBrief.trim()}`);
  }
  for (const m of teamMembers) {
    lines.push(`- ${m.name}（${m.role || (isZh ? "成员" : "Member")}）：${(m.bio || "").slice(0, 100)}`);
  }
  return lines.join("\n");
}

/**
 * Lightweight Chat-Layer Squad Orchestration Protocol Plugin (`squad-dispatch`).
 *
 * - Depth-locked to 1: any persona marked with `SQUAD_DELEGATE_MARKER` never spawns sub-roles.
 * - Activates automatically inside squad-orchestrated groups for the Lead persona so mid-flight
 *   requirement changes and "开始/继续" commands ALWAYS have structured Task Map replanning power
 *   (preventing dead plain-text `@member` dispatches that never advance the Task Map).
 * - Supports both initial creation (`mode: "create"`) and stateful incremental merging (`mode: "merge"`
 *   + `keepCompleted` + optional `autoExecute`).
 */
export const squadDispatchContextPlugin: TurnContextPlugin = {
  id: "squad-dispatch",
  name: "Team Squad Dispatch Protocol",

  collect(input: TurnContextPluginInput): TurnContextContribution | null {
    const { activePersona, room, userText } = input;
    const cleaned = (userText || "").trim();
    if (!cleaned) return null;

    // Depth-1 hard lock: delegated specialist personas never recursively spawn sub-squads
    if ((activePersona.systemPrompt || "").includes(SQUAD_DELEGATE_MARKER)) {
      return null;
    }

    // Do not inject during internal sub-task dispatch prompts
    if (cleaned.startsWith("[主线派单") || cleaned.startsWith("[Task Dispatch")) {
      return null;
    }

    const inGroup = room.kind === "group" || room.personas.length > 1;
    const hasDelegates = room.personas.some((p) =>
      (p.systemPrompt || "").includes(SQUAD_DELEGATE_MARKER),
    );
    const hasSquadState = Boolean(room.squadState && room.squadState.nodes.length > 0);
    const isActiveSquadGroup = inGroup && (hasSquadState || hasDelegates);

    const explicitIntent = SQUAD_INTENT_RE.test(cleaned);
    const autonomousFit = COMPLEX_GROUP_AUTONOMY_RE.test(cleaned);

    if (!explicitIntent && !autonomousFit && !isActiveSquadGroup) {
      return null;
    }

    const isZh = input.locale !== "en";
    const taskMapSnapshot = isActiveSquadGroup
      ? buildLiveTaskMapSnapshot(
          room.squadState,
          room.personas,
          activePersona.id,
          room.sharedBrief,
          isZh,
        )
      : "";

    if (!isZh) {
      const existingMembersHint = inGroup
        ? `Current group members: ${room.personas
            .filter((p) => !p.id.startsWith("persona_host_"))
            .map((p) => `${p.name} (${p.role || "Member"})`)
            .join(", ")}. Reuse existing members by exact name, add new ones only if truly needed, or remove unneeded ones.`
        : "You may decide whether this task benefits from creating a team group with 2-4 distinct specialists (name format: `Name · Role`, e.g. `Alex Chen · Frontend Engineer`). If a solo reply is enough and the user did not ask for a team, just answer normally without a code block.";

      const mergeRules = isActiveSquadGroup
        ? [
            "INCREMENTAL MERGE & REPLANNING RULES (Active Squad Group):",
            "- When the user appends a new idea/requirement mid-flight or says 'start / continue / proceed', you MUST merge the new requirement into `mainBrief` (preserving prior goals) and update the existing Task Map via a ```tedcub-squad block with `\"mode\": \"merge\"`.",
            "- NEVER just write plain text like '@Member please start working' without a ```tedcub-squad block — plain text does NOT advance the Task Map or dispatch member rooms!",
            "- Keep existing completed members whose work is unaffected by listing their names in `keepCompleted` (and omitting them from `delegates`). Only include members in `delegates` who need to run, resume, or update their work.",
            "- Set `\"autoExecute\": true` ONLY when the user explicitly commands immediate execution/resumption (e.g. 'start', 'go ahead', 'add this and keep running'); otherwise leave `autoExecute` false so the user can review the updated Task Map card first.",
          ]
        : [];

      const promptBlock = [
        ...(taskMapSnapshot ? [taskMapSnapshot, ""] : []),
        "=== Team Coordination Protocol (Lead Controls) ===",
        "As the Lead, you manage: (1) Merging new requirements into the main goal, (2) Assigning/updating tasks for existing or new members (`delegates`), (3) Keeping unaffected completed members (`keepCompleted`), (4) Removing unneeded members (`removeMembers`).",
        "CRITICAL RULE: NEVER call internal runtime tools like `define_subagent`, `invoke_subagent`, `swarm`, or `run_workflow` for team collaboration. In Tedcub, team members live as visible chat participants and are dispatched EXCLUSIVELY via the ```tedcub-squad JSON block below.",
        existingMembersHint,
        ...mergeRules,
        "When creating/updating the team plan or advancing the Task Map, reply in 2 short parts:",
        "1. First, reply naturally in 2-4 plain sentences explaining how the requirement merges and who does what.",
        "2. At the very end, append ONE valid JSON block fenced with ```tedcub-squad (no comments):",
        "```tedcub-squad",
        "{",
        ...(isActiveSquadGroup ? ['  "mode": "merge",', '  "autoExecute": false,'] : []),
        '  "projectTitle": "Short project title",',
        '  "mainBrief": "1 concise sentence merging original goal + any new requirements",',
        ...(isActiveSquadGroup
          ? ['  "keepCompleted": ["Optional exact name of already-done unaffected member"],']
          : []),
        '  "delegates": [',
        "    {",
        '      "name": "Name · Role",',
        '      "role": "Short role label",',
        '      "bio": "Scope & boundary",',
        '      "task": "Concrete merged task assigned to this member"',
        "    }",
        "  ],",
        '  "removeMembers": [',
        "    {",
        '      "name": "Exact name of existing group member to remove (optional)",',
        '      "reason": "Short reason"',
        "    }",
        "  ]",
        "}",
        "```",
        "Rules: Keep `delegates` to 0-4 non-overlapping members (use `[]` if only removing members). Omit `removeMembers` / `keepCompleted` when unused. Specialists report directly back to the group.",
        "=== End Protocol ===",
      ].join("\n");

      return {
        pluginId: "squad-dispatch",
        promptBlock,
        step: {
          id: "plugin_squad_dispatch",
          title: isActiveSquadGroup ? "Task Map replanning ready" : "Team coordination ready",
          detail: isActiveSquadGroup
            ? "Lead has live Task Map checkpoint and can merge & re-dispatch nodes"
            : "Lead can invite members, assign tasks, or remove unneeded members",
        },
      };
    }

    const existingMembersHint = inGroup
      ? `当前群内已有成员：${room.personas
          .filter((p) => !p.id.startsWith("persona_host_"))
          .map((p) => `${p.name}（${p.role || "成员"}）`)
          .join("、")}（优先沿用原名给现有成员更新任务，仅在确有必要时新增角色，或把不再需要的成员请出群）。`
      : "你可自主判断当前任务是否需要建群拉人协作（2～4 位职责不重叠的成员，命名如「林书瑶 · 文案策划」）；如果用户没要求建群且你一个人就能直接搞定，就正常回复，不必强行附派单卡。";

    const mergeRules = isActiveSquadGroup
      ? [
          "增量需求合并与任务脑图重排铁律（本群已有分工结构）：",
          "- 当用户中途暂停、插话追加新想法，或直接说“开始 / 继续 / 推进”时，你**必须**把新需求合并进 `mainBrief`（保留原主目标与前序共识），并在回复末尾输出 `\"mode\": \"merge\"` 的 ```tedcub-squad JSON 块来真正更新任务脑图并派发节点。",
          "- 严禁只在纯文字里空喊“@某成员 请开始推进”而不附 ```tedcub-squad 块——纯文字 @ 不会驱动右侧任务脑图，也不会唤醒成员干活！",
          "- 尽量复用现有群成员的精确名字，绝不重复捏同岗位新人；若某位成员已经 `[已完成]` 且不受本次新需求影响，把其名字列入 `keepCompleted`（不要重复放进 `delegates`），系统会自动保留其已完成成果。",
          "- 仅当用户明确指令立即开跑/继续（如“开始”“继续推进”“直接加上继续跑”）时才设置 `\"autoExecute\": true`；若用户只是提出新想法待确认，则设为 `false` 让用户先看合并后的派单卡。",
        ]
      : [];

    const promptBlock = [
      ...(taskMapSnapshot ? [taskMapSnapshot, ""] : []),
      "=== 群聊统筹协议（主控权限） ===",
      "作为本群唯一主控统筹，你负责：① 将用户的新增想法合并进主任务目标；② 沿用或调整群成员分工（`delegates`）；③ 保留不受影响的已完成节点（`keepCompleted`）；④ 请出不再需要的成员（`removeMembers`）。",
      "重要硬规：严禁调用底层 `define_subagent`、`invoke_subagent`、`swarm` 或 `run_workflow` 工具去私下开隐藏子代理。在 Tedcub 中，所有拉人、派单、更新任务脑图和请出群都必须通过末尾输出 ```tedcub-squad 代码块交由可见群聊界面执行。",
      existingMembersHint,
      ...mergeRules,
      "当你需要建群拉人、合并新需求重排分工、推进成员干活或请出成员时，请按以下两步回复：",
      "1. 先用自然大白话说明合并后的安排（2～4 句话，说清保留谁、调整谁的活、下一步怎么跑）；",
      "2. 在回复末尾附上且仅附上一个合法 JSON 代码块 ```tedcub-squad（不要加注释）：",
      "```tedcub-squad",
      "{",
      ...(isActiveSquadGroup ? ['  "mode": "merge",', '  "autoExecute": false,'] : []),
      '  "projectTitle": "简短项目/群名称",',
      '  "mainBrief": "一句话说清合并后的主任务目标与关键约束",',
      ...(isActiveSquadGroup
        ? ['  "keepCompleted": ["已完成且不受影响的成员原名（可选）"],']
        : []),
      '  "delegates": [',
      "    {",
      '      "name": "姓名 · 角色",',
      '      "role": "简短职责（12字内）",',
      '      "bio": "分工边界",',
      '      "task": "分派给该成员的具体任务与交付要求（含合并后的新增要求）"',
      "    }",
      "  ],",
      '  "removeMembers": [',
      "    {",
      '      "name": "要请出群的现有成员名称（仅需请出时填写）",',
      '      "reason": "简短原因（如：该环节已完成/暂不需要）"',
      "    }",
      "  ]",
      "}",
      "```",
      "注意：如果只是把人请出群而不派新任务，`delegates` 可为空数组 `[]`；没有要请出/保留的成员时，省略对应字段即可。成员数量控制在 0～4 位，各自直接回群汇报，不要互相循环闲聊。",
      "=== 协议结束 ===",
    ].join("\n");

    return {
      pluginId: "squad-dispatch",
      promptBlock,
      step: {
        id: "plugin_squad_dispatch",
        title: isActiveSquadGroup ? "任务脑图增量重排就绪" : "群聊统筹能力已就绪",
        detail: isActiveSquadGroup
          ? "主控已读取当前脑图断点，可将新需求合并并重排节点"
          : "主控可自主拉人进群、分派任务或请出不需要的成员",
      },
    };
  },
};
