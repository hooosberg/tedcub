import type {
  ComposerHighlightSpan,
  ComposerPluginContext,
  ComposerSuggestion,
  ComposerTriggerMatch,
  ComposerTriggerPlugin,
} from "../types";

function maskCodeSpansPreserveOffsets(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, (m) => " ".repeat(m.length))
    .replace(/`[^`\n]*`/g, (m) => " ".repeat(m.length));
}

interface GoalSlashItem {
  id: string;
  key: string;
  label: string;
  insertText: string;
  sublabel: string;
  avatar: string;
  badge: string;
  searchText: string;
}

const GOAL_SLASH_ITEMS: readonly GoalSlashItem[] = [
  {
    id: "goal_start",
    key: "goal",
    label: "/goal <一句话目标>",
    insertText: "/goal ",
    sublabel: "开启长任务目标闭环（防早退 / 防休眠 / 审批超时暂停 / 重启自愈）",
    avatar: "🎯",
    badge: "目标",
    searchText: "goal start 长任务 闭环 目标 无人值守",
  },
  {
    id: "goal_status",
    key: "goal status",
    label: "/goal status",
    insertText: "/goal status",
    sublabel: "查看当前房间目标状态、跳数预算与挂载任务",
    avatar: "📊",
    badge: "状态",
    searchText: "goal status 状态 进度 预算",
  },
  {
    id: "goal_events",
    key: "goal events",
    label: "/goal events",
    insertText: "/goal events",
    sublabel: "查看目标状态流转审计流水（只读追加）",
    avatar: "🧾",
    badge: "审计",
    searchText: "goal events audit log 审计 流水",
  },
  {
    id: "goal_pause",
    key: "goal pause",
    label: "/goal pause",
    insertText: "/goal pause",
    sublabel: "手动暂停当前目标并取消等待定时器",
    avatar: "⏸️",
    badge: "暂停",
    searchText: "goal pause 暂停",
  },
  {
    id: "goal_resume",
    key: "goal resume",
    label: "/goal resume",
    insertText: "/goal resume",
    sublabel: "从断点恢复已暂停或待授权的目标",
    avatar: "▶️",
    badge: "恢复",
    searchText: "goal resume continue 恢复 继续",
  },
  {
    id: "goal_stop",
    key: "goal stop",
    label: "/goal stop",
    insertText: "/goal stop",
    sublabel: "终止关闭当前目标",
    avatar: "🛑",
    badge: "停止",
    searchText: "goal stop 停止 终止 关闭",
  },
];

/**
 * Modular `/goal` Slash Command Plugin (Layer 1 · Composer).
 *
 * Matches at the start of input (`/`, `/g`, `/goal ...`) or after whitespace
 * mid-sentence (`/g`, `/goal ...`) while ignoring lone mid-sentence `/`,
 * POSIX paths (`/Users/...`), and URLs (`https://.../goal`).
 * Removing this single file from `composer/registry.ts` cleanly uninstalls `/goal`
 * autocomplete and its `+` menu entry with zero changes to `ChatComposer.tsx`.
 */
function hasMatchingGoalSubcommand(query: string): boolean {
  const q = (query || "").trim().toLowerCase();
  if (!q) return true;
  return GOAL_SLASH_ITEMS.some(
    (item) =>
      item.key.includes(q) ||
      item.label.toLowerCase().includes(q) ||
      item.searchText.toLowerCase().includes(q),
  );
}

export const goalCommandPlugin: ComposerTriggerPlugin = {
  id: "goal-command",
  trigger: "/",
  headerText: "斜杠指令 · 长任务目标闭环",
  headerTextEn: "Slash Command · Durable Goal",
  multiSelect: false,
  menuItem: {
    label: "长任务目标",
    labelEn: "Durable Goal",
    description: "插入 /goal，后面文字即成为长任务目标",
    descriptionEn: "Insert /goal; trailing text becomes the goal",
    shortcutHint: "/goal",
    insertToken: "/goal ",
    icon: "target",
    openSuggestionsAfterInsert: false,
    order: 20,
  },
  emptyText: (q) => `未找到匹配的指令「/${q}」`,
  match(beforeCaret: string): ComposerTriggerMatch | null {
    // 1. Start of input: `/`, `/g`, `/go`, `/goa`, `/goal`, or `/goal <matching subcmd>`.
    const startMatch = beforeCaret.match(/^(\s*)\/(|g|go|goa|goal(?:\s+[a-zA-Z]*)?)$/i);
    if (startMatch) {
      const query = (startMatch[2] || "").trim().toLowerCase();
      // Never block typing free-form English objectives after `/goal ` (e.g. `/goal run batch-job`).
      if (query.startsWith("goal ") && !hasMatchingGoalSubcommand(query)) {
        return null;
      }
      return {
        pluginId: "goal-command",
        trigger: "/",
        startIndex: startMatch[1].length,
        query,
      };
    }

    // 2. Mid-sentence after whitespace: `/g`, `/go`, `/goa`, `/goal`, or `/goal <matching subcmd>`.
    //    Never triggers on lone `/` (e.g. `A / B`), POSIX paths (`/Users/foo`), or URLs.
    const midMatch = beforeCaret.match(/(?:^|\s)(\/(g|go|goa|goal(?:\s+[a-zA-Z]*)?))$/i);
    if (midMatch) {
      const token = midMatch[1];
      const query = (midMatch[2] || "").trim().toLowerCase();
      if (query.startsWith("goal ") && !hasMatchingGoalSubcommand(query)) {
        return null;
      }
      return {
        pluginId: "goal-command",
        trigger: "/",
        startIndex: beforeCaret.length - token.length,
        query,
      };
    }

    return null;
  },
  getSuggestions(query: string, _ctx: ComposerPluginContext): ComposerSuggestion[] {
    const q = (query || "").trim().toLowerCase();
    const filtered = !q
      ? GOAL_SLASH_ITEMS
      : GOAL_SLASH_ITEMS.filter(
          (item) =>
            item.key.includes(q) ||
            item.label.toLowerCase().includes(q) ||
            item.searchText.toLowerCase().includes(q),
        );
    return filtered.map((item) => ({
      id: item.id,
      label: item.label,
      insertText: item.insertText,
      sublabel: item.sublabel,
      avatar: item.avatar,
      badge: item.badge,
      searchText: item.searchText,
      disableMultiSelect: true,
      actionLabel: "填入",
      actionLabelEn: "Insert",
    }));
  },
  findActiveHighlights(text: string, _ctx: ComposerPluginContext): ComposerHighlightSpan[] {
    if (!text || !/\/goal/i.test(text)) return [];
    const masked = maskCodeSpansPreserveOffsets(text);

    // 1. Start-of-input `/goal` (plus optional control subcommand like `/goal status`, `/goal pause`).
    const startMatch = masked.match(
      /^(\s*)(\/goal(?:\s+(?:status|events|audit|log|pause|resume|stop))?)(?=\s|$)/i,
    );
    if (startMatch) {
      const start = startMatch[1].length;
      const end = start + startMatch[2].length;
      return [{ pluginId: this.id, start, end, text: text.slice(start, end) }];
    }

    // 2. Mid-sentence after whitespace/newline: strictly `/goal` (mirrors `parseGoalSlashCommand`,
    //    never highlights POSIX paths like `/path/to/goal`, URLs, `/goalx`, or code spans).
    const midMatch = masked.match(/(?:^|\s)(\/goal)(?=\s|$)/i);
    if (!midMatch || typeof midMatch.index !== "number") return [];
    const start = midMatch.index + midMatch[0].length - midMatch[1].length;
    const end = start + midMatch[1].length;
    return [{ pluginId: this.id, start, end, text: text.slice(start, end) }];
  },
};
