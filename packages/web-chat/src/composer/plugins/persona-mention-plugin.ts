import type { Persona, VirtualRoom } from "../../api";
import type {
  ComposerPluginContext,
  ComposerSuggestion,
  ComposerTriggerMatch,
  ComposerTriggerPlugin,
} from "../types";

function extractShortName(fullName: string): string {
  const cleaned = fullName.trim();
  const parts = cleaned.split(/\s*[·•・|\-—/]\s*/);
  return (parts[0] || cleaned).trim() || cleaned;
}

interface RecentPersonaEntry {
  persona: Persona;
  room: VirtualRoom;
  shortName: string;
  updatedTs: number;
}

function collectRecentRealPersonas(rooms: VirtualRoom[]): RecentPersonaEntry[] {
  const seenPersonaIds = new Set<string>();
  const entries: RecentPersonaEntry[] = [];

  for (const room of rooms) {
    if (room.kind !== "direct" || room.archived) continue;
    const primary =
      room.personas.find((p) => p.id === room.primaryPersonaId) || room.personas[0];
    if (!primary) continue;
    if (primary.profileInitialized === false || primary.name === "新搭档") continue;
    if (
      primary.id.startsWith("persona_host_") ||
      (primary.systemPrompt || "").includes("<!-- tedcub:squad-delegate -->")
    ) {
      continue;
    }
    if (seenPersonaIds.has(primary.id)) continue;
    seenPersonaIds.add(primary.id);

    const updatedTs = Date.parse(room.updatedAt || room.createdAt || "") || 0;
    entries.push({
      persona: primary,
      room,
      shortName: extractShortName(primary.name),
      updatedTs,
    });
  }

  entries.sort((a, b) => b.updatedTs - a.updatedTs);
  return entries;
}

export const personaMentionPlugin: ComposerTriggerPlugin = {
  id: "persona-mention",
  trigger: "@",
  headerText: "选择要提及的搭档（自动轻量化接入 TA 的近期摘要）",
  emptyText: (query) =>
    query
      ? `未找到名为「${query}」的已有搭档`
      : "先聊出几位搭档后，输入 @ 即可随时引入 TA 的近期摘要",

  match(beforeCaret: string, caretIndex: number): ComposerTriggerMatch | null {
    const m = beforeCaret.match(/(?:^|[\s，。！？,.;:：()（）])@([^\s@]{0,24})$/);
    if (!m) return null;
    const query = m[1] || "";
    const tokenLen = query.length + 1; // "@" + query
    return {
      pluginId: this.id,
      trigger: "@",
      startIndex: caretIndex - tokenLen,
      query,
    };
  },

  getSuggestions(rawQuery: string, ctx: ComposerPluginContext): ComposerSuggestion[] {
    const q = rawQuery.trim().toLowerCase();
    const list: ComposerSuggestion[] = [];
    const addedPersonaIds = new Set<string>();

    const recentEntries = collectRecentRealPersonas(ctx.rooms);
    const shortNameCounts = new Map<string, number>();
    for (const e of recentEntries) {
      const k = e.shortName.toLowerCase();
      shortNameCounts.set(k, (shortNameCounts.get(k) || 0) + 1);
    }

    const pickInsertName = (fullName: string) => {
      const short = extractShortName(fullName);
      return (shortNameCounts.get(short.toLowerCase()) || 0) > 1 ? fullName : short;
    };

    // 1. Inside a group chat: `@所有人` + current group members come first
    if (ctx.isGroup && ctx.groupMembers.length > 0) {
      list.push({
        id: "mention_all",
        label: "所有人",
        insertText: "@所有人 ",
        sublabel: `并行交叉审核（${ctx.groupMembers.length} 位群成员独立给意见）`,
        avatar: "📢",
        badge: "群聊",
      });
      for (const m of ctx.groupMembers) {
        if (m.profileInitialized === false || m.name === "新搭档") continue;
        addedPersonaIds.add(m.id);
        const insertName = pickInsertName(m.name);
        list.push({
          id: `group_member_${m.id}`,
          label: m.name,
          insertText: `@${insertName} `,
          sublabel: m.role || m.bio || "群成员",
          avatar: m.avatar || "🤖",
          badge: "群成员",
        });
      }
    }

    // 2. Recently created real personas from direct chats (lightweight cross-session summary bridge)
    for (const entry of recentEntries) {
      if (addedPersonaIds.has(entry.persona.id)) continue;
      // In a 1-on-1 direct chat, skip the room's own active speaker (already in current context)
      if (!ctx.isGroup && ctx.currentRoomId && entry.room.id === ctx.currentRoomId) {
        continue;
      }
      addedPersonaIds.add(entry.persona.id);

      const insertName = pickInsertName(entry.persona.name);
      const topicHint =
        entry.room.latestTopicSummary?.trim() ||
        entry.persona.bio?.trim() ||
        entry.persona.role ||
        "近期搭档";

      list.push({
        id: `persona_${entry.persona.id}`,
        label: entry.persona.name,
        insertText: `@${insertName} `,
        sublabel: topicHint,
        avatar: entry.persona.avatar || "🤖",
        badge: "接入摘要",
      });
    }

    if (!q) return list.slice(0, 10);
    return list
      .filter(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.sublabel.toLowerCase().includes(q) ||
          c.insertText.toLowerCase().includes(q),
      )
      .slice(0, 10);
  },
};
