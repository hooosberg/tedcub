export type AppLanguage = "zh-CN" | "en";

const ZH_CN = {
  // Common
  "common.close": "关闭",
  "common.settings": "设置",
  "common.today": "今天",
  "common.yesterday": "昨天",
  "common.me": "我",
  "common.copy": "复制",
  "common.copied": "已复制",

  // Sidebar
  "sidebar.newChat": "新建聊天",
  "sidebar.collapse": "收起左侧栏 (⌘\\)",
  "sidebar.expand": "展开左侧栏 (⌘\\)",
  "sidebar.searchPlaceholder": "搜索聊天或记录…",
  "sidebar.emptyHint": "点右上角 + 开始新对话",
  "sidebar.openSettings": "打开设置窗口 (⌘,)",
  "sidebar.newConversation": "新对话",
  "sidebar.modelOnline": "模型在线",
  "sidebar.demoMode": "离线演示模式",
  "sidebar.pin": "置顶聊天",
  "sidebar.unpin": "取消置顶",
  "sidebar.delete": "删除聊天",
  "sidebar.showMore": "显示更多",
  "sidebar.statusTyping": "正在打字",
  "sidebar.statusAwaitingReply": "有新回复",
  "sidebar.statusWaitingApproval": "等待确认",
  "sidebar.statusError": "回复异常",
  "sidebar.noMessages": "暂无消息",

  // DraftStage
  "draft.subtitle":
    "发一句话、拖入文件或 @ 提及——聊着聊着长出你的专属搭档，拉进群就像老板带团队",
  "draft.starter1": "帮我梳理一个极简版本发布计划",
  "draft.starter2": "检查一下当前 SOP 中枢里的发布规范",
  "draft.starter3": "一起头脑风暴下一阶段的产品思路",
  "draft.placeholder": "发一句话开始新对话，或输入 @ 提及已有搭档…",

  // ChatStage
  "chat.openInfo": "聊天详情",
  "chat.openGroupInfo": "群聊信息",
  "chat.openLeftSidebar": "展开左侧栏 (⌘\\)",
  "chat.openRightPane": "打开右侧栏 (⌘⇧\\)",
  "chat.closeRightPane": "收起右侧栏 (⌘⇧\\)",
  "chat.openMobileSidebar": "展开会话列表",
  "chat.loadOlder": "加载更早记录",
  "chat.loadEarlierDay": "加载前一天 / 更早记录",
  "chat.loadingOlder": "正在加载更早记录…",
  "chat.emptyGroup":
    "直接说话会由群主持人自动接话；输入 @ 可指定成员或 @所有人 并行交叉审核",
  "chat.emptyDirectPrefix": "开始和",
  "chat.emptyDirectSuffix": "聊天吧",
  "chat.rewindEdit": "回退编辑",
  "chat.rewindEditTitle": "回退到此条消息前，并将内容退回输入框重新编辑",
  "chat.continueGen": "继续生成",
  "chat.continueGenTitle": "接着刚才暂停的地方继续生成",
  "chat.restoreHere": "恢复到此处",
  "chat.restoreHereTitle": "恢复到此轮对话节点（撤销之后的聊天并从这里继续聊，支持一键撤销）",
  "chat.stoppedBadge": "已手动停止",
  "chat.crossReviewBadge": "交叉审核",
  "chat.scrollToBottom": "回到底部",
  "chat.composerPlaceholder": "输入消息，可拖入文件、粘贴图片或 @ 搭档接入摘要…",
  "chat.composerGroupPlaceholder": "直接发言或 @ 指定成员 / @所有人 交叉审核…",

  // Settings Navigation
  "settings.title": "设置",
  "settings.closeTitle": "关闭设置 (Esc)",
  "settings.group.general": "常用设置",
  "settings.group.system": "内核与诊断",
  "settings.group.info": "应用信息",

  "settings.nav.general.label": "常规",
  "settings.nav.general.subtitle": "外观主题、界面语言、提示音与聊天时间偏好",
  "settings.nav.model.label": "模型与上下文",
  "settings.nav.model.subtitle": "接口、默认模型、单段上限与接力摘要",
  "settings.nav.auth.label": "授权与权限",
  "settings.nav.auth.subtitle": "跨平台工具审批规则与 macOS 系统权限",
  "settings.nav.plugins.label": "插件与 Pi 能力",
  "settings.nav.plugins.subtitle": "界面插件开关与底层 Tools / Skills / MCP",
  "settings.nav.archive.label": "回收站",
  "settings.nav.archive.subtitle": "查看、恢复或清理已移除的对话与历史记录",
  "settings.nav.sop.label": "SOP 内核与中枢",
  "settings.nav.sop.subtitle": "工作流状态、中枢节点与手动切段",
  "settings.nav.trails.label": "痕量避坑记忆",
  "settings.nav.trails.subtitle": "trails.log 通道健康与红线约束",
  "settings.nav.diag.label": "运行诊断与耗时",
  "settings.nav.diag.subtitle": "每轮首字延迟、工具调用与 Token 追踪",
  "settings.nav.about.label": "关于",
  "settings.nav.about.subtitle": "版本信息、本地隐私原则、开源组件与官网链接",

  "settings.badge.readonly": "只读",
  "settings.badge.fullAuto": "自动",
  "settings.badge.workspace": "工作区",

  // General Settings Panel
  "general.appearance.title": "外观皮肤",
  "general.appearance.desc": "统一控制界面皮肤、原生液态玻璃底板与侧边栏反色，默认自动跟随系统深浅切换。",
  "general.appearance.light": "浅色",
  "general.appearance.lightDesc": "浅色皮肤与浅色液态玻璃",
  "general.appearance.dark": "深色",
  "general.appearance.darkDesc": "深色皮肤与深色液态玻璃",
  "general.appearance.system": "跟随系统",
  "general.appearance.systemDesc": "随 macOS 深浅同步切换（默认）",
  "general.appearance.activeLabel": "当前生效",

  "general.language.title": "界面语言",
  "general.language.desc": "控制界面菜单、思考步骤与新建搭档的默认语言（以英文为底层基准，中文为原生适配）。",
  "general.language.zh": "简体中文",
  "general.language.en": "English",
  "general.language.note": "提示：切换语言后，思考状态、新建搭档命名与默认回复均会自动跟随适配。",

  "general.sound.title": "提示音与音效",
  "general.sound.desc": "为对话任务完成与定时任务设置专属提示音，内置开源禅意法器与极简轻音。",
  "general.sound.enabledLabel": "已开启",
  "general.sound.mutedLabel": "已静音",
  "general.sound.masterToggle": "启用软件提示音",
  "general.sound.volume": "提示音量",
  "general.sound.slotChatTitle": "对话与任务完成",
  "general.sound.slotChatDesc": "AI 回复或协作任务结束时提示",
  "general.sound.slotScheduleTitle": "定时通知与执行",
  "general.sound.slotScheduleDesc": "定时提醒与定时执行共用音效",
  "general.sound.pickerForPrefix": "当前正在设置：",
  "general.sound.pickerHint": "点击即试听 · 开源免费音源",
  "general.sound.previewBtn": "试听",
  "general.sound.selectedTag": "已选",

  "general.timeline.title": "聊天时间线与日期分隔",
  "general.timeline.desc": "类似微信的按自然日自动分段，跨天或回顾一周以上历史记录时一目了然。",
  "general.timeline.rule1": "跨天自动插入日期分隔线（如「今天 · 12月8日 周二」「昨天」「12月5日 周六」）",
  "general.timeline.rule2": "今天的消息底部显示精简时分（如 14:25）；今天以外的消息自动带上日期（如 昨天 14:25 / 12/05 14:25）",
  "general.timeline.rule3": "同日间隔超过 5 分钟自动补充时间节点，鼠标悬停气泡时间可查看精确到秒的完整时间戳",

  // About Settings Panel (WitNote-inspired)
  "about.tagline":
    "本地优先的 SOP 协同聊天工作台：边聊边沉淀可复用搭档、外置记忆与可控执行。",
  "about.versionPrefix": "版本",
  "about.sopCoreLabel": "SOP 内核",
  "about.platformLabel": "运行环境",
  "about.section.principles": "关于与隐私原则",
  "about.principle.privacy":
    "无需账号、无广告、无行为追踪。聊天记录、人设与本地数据库默认保存在你的设备上；仅在你配置并主动发送消息时，才向所选模型服务商发起请求。",
  "about.principle.architecture":
    "支持外部代理（CLI）、网关与自定义 OpenAI 兼容模型接口；采用六层模块化与插件化架构，核心能力透明可查、按需扩展。",
  "about.principle.safety":
    "你的对话内容与本地文件绝不用于平台模型训练。涉及高风险文件改动、命令执行或外部操作的工具调用，均受本地授权闸门管控，未经你确认绝不静默执行。",
  "about.section.links": "链接与许可",
  "about.link.website": "官方网站",
  "about.link.privacy": "隐私政策",
  "about.link.terms": "服务条款",
  "about.link.github": "GitHub",
  "about.link.thirdParty": "第三方开源许可说明",
  "about.thirdParty.intro":
    "Tedcub 使用了以下优秀开源项目（后续正式版将自动生成完整 LICENSE 清单）：",
  "about.draftNotice":
    "当前为关于页基础框架与初版文案，正式发版前将进一步完善详细文档、更新日志与合规条款链接。",
  "about.copyright": "© 2026 Hooosberg · Tedcub",

  // Rail & Contacts
  "rail.chats": "聊天",
  "rail.contacts": "联系人",
  "rail.schedules": "定时与提醒",
  "rail.settings": "设置",

  "contacts.title": "通讯录",
  "contacts.searchPlaceholder": "搜索联系人或群聊…",
  "contacts.newPartner": "新建搭档",
  "contacts.section.partners": "协作搭档",
  "contacts.section.groups": "群聊",
  "contacts.emptyList": "还没有已生成的搭档，聊起来或点上方 + 新建一个",
  "contacts.emptyStageTitle": "选择一个联系人或群聊",
  "contacts.emptyStageDesc": "在这里管理所有协作搭档、修改资料备注，或点击「发消息」随时开启对话。",
  "contacts.sendMessage": "发消息",
  "contacts.openGroup": "进入群聊",
  "contacts.unfollow": "取消关注",
  "contacts.unfollowTitle": "取消关注该搭档？",
  "contacts.unfollowDesc": "该角色将从通讯录和聊天列表中移除；角色档案与历史聊天记录仍会安全保留在「设置 → 聊天存档与恢复」回收站中，随时可一键完整恢复。",
  "contacts.unfollowConfirm": "确认取消关注",
  "contacts.editProfile": "编辑资料",
  "contacts.save": "保存",
  "contacts.cancel": "取消",
  "contacts.roleLabel": "角色定位",
  "contacts.bioLabel": "简介 / 备注",
  "contacts.promptLabel": "协作指令",
  "contacts.groupsLabel": "所在群聊",
  "contacts.membersLabel": "群成员",
  "contacts.sharedBriefLabel": "群共享简报",
  "contacts.chatClearedHint": "已删除该聊天记录，点「发消息」将以全新空白上下文继续对话；如需找回旧记录可在「设置 → 聊天存档与恢复」恢复。",
  "contacts.createTitle": "新建协作搭档",
  "contacts.createNamePlaceholder": "搭档名称（例如：林知微 · 产品策划）",
  "contacts.createBioPlaceholder": "一句话定位或擅长事项（可选）",
  "contacts.createSubmit": "创建并打开",

  // Archive / Trash / Global Search
  "archive.tab.trash": "回收站",
  "archive.tab.search": "聊天记录搜索",
  "archive.trashEmpty": "回收站为空。取消关注的角色或已删除的聊天都会按角色安全留存在 chat.db 中，随时可一键恢复角色与完整记录。",
  "archive.badge.unfollowed": "已取消关注",
  "archive.badge.chatCleared": "已删除聊天",
  "archive.restoreAll": "恢复角色与记录",
  "archive.purge": "彻底清除",
  "archive.searchPlaceholder": "搜索所有角色的历史聊天记录（留空按天惰性浏览最近 24 小时）…",
  "archive.loadEarlierDay": "加载前一天 / 更早记录",
  "archive.loadMore": "加载下一页（最多 50 条）",
  "archive.windowHint": "按 24 小时日窗口惰性加载（单批上限 50 条）",
  "archive.searchEmpty": "当前范围暂无匹配的聊天记录",
  "archive.allLoaded": "已加载全部记录",

  // Attachments & Reader
  "chat.clickToPreview": "点击在右侧预览",
  "chat.zoomImage": "放大查看",
  "reader.zoomIn": "放大",
  "reader.zoomOut": "缩小",
  "reader.zoomReset": "适应窗口",
  "reader.fullscreen": "全屏查看",

  // History Search
  "history.title": "查记录与历史段落书签",
} as const;

export type I18nKey = keyof typeof ZH_CN;

const EN: Record<I18nKey, string> = {
  // Common
  "common.close": "Close",
  "common.settings": "Settings",
  "common.today": "Today",
  "common.yesterday": "Yesterday",
  "common.me": "Me",
  "common.copy": "Copy",
  "common.copied": "Copied",

  // Sidebar
  "sidebar.newChat": "New Chat",
  "sidebar.collapse": "Collapse sidebar (⌘\\)",
  "sidebar.expand": "Expand sidebar (⌘\\)",
  "sidebar.searchPlaceholder": "Search chats & history…",
  "sidebar.emptyHint": "Click + above to start a new chat",
  "sidebar.openSettings": "Open Settings (⌘,)",
  "sidebar.newConversation": "New Chat",
  "sidebar.modelOnline": "Model online",
  "sidebar.demoMode": "Offline Demo",
  "sidebar.pin": "Pin chat",
  "sidebar.unpin": "Unpin chat",
  "sidebar.delete": "Delete chat",
  "sidebar.showMore": "Show more",
  "sidebar.statusTyping": "Typing",
  "sidebar.statusAwaitingReply": "New reply",
  "sidebar.statusWaitingApproval": "Needs approval",
  "sidebar.statusError": "Reply failed",
  "sidebar.noMessages": "No messages yet",

  // DraftStage
  "draft.subtitle":
    "Send a message, drop a file, or @ mention a partner — build your dedicated SOP crew as you chat.",
  "draft.starter1": "Draft a minimalist release plan for this version",
  "draft.starter2": "Check the release guidelines in the current SOP Hub",
  "draft.starter3": "Brainstorm product direction for the next milestone",
  "draft.placeholder": "Send a message to start a chat, or type @ to mention a partner…",

  // ChatStage
  "chat.openInfo": "Chat details",
  "chat.openGroupInfo": "Group info",
  "chat.openLeftSidebar": "Show left sidebar (⌘\\)",
  "chat.openRightPane": "Open right sidebar (⌘⇧\\)",
  "chat.closeRightPane": "Close right sidebar (⌘⇧\\)",
  "chat.openMobileSidebar": "Open chat list",
  "chat.loadOlder": "Load earlier messages",
  "chat.loadEarlierDay": "Load earlier day / older messages",
  "chat.loadingOlder": "Loading earlier messages…",
  "chat.emptyGroup":
    "Send a message to talk with the host; type @ to pick a member or @all for parallel cross-review.",
  "chat.emptyDirectPrefix": "Start chatting with",
  "chat.emptyDirectSuffix": "",
  "chat.rewindEdit": "Edit & rewind",
  "chat.rewindEditTitle": "Rewind before this message and restore it into the input box",
  "chat.continueGen": "Continue",
  "chat.continueGenTitle": "Continue generating from where it stopped",
  "chat.restoreHere": "Restore here",
  "chat.restoreHereTitle": "Restore conversation to this point (supports one-click undo)",
  "chat.stoppedBadge": "Stopped",
  "chat.crossReviewBadge": "Cross-Review",
  "chat.scrollToBottom": "Jump to latest",
  "chat.composerPlaceholder": "Message, drop files, paste images, or @ a partner…",
  "chat.composerGroupPlaceholder": "Message or @ a member / @all for cross-review…",

  // Settings Navigation
  "settings.title": "Settings",
  "settings.closeTitle": "Close Settings (Esc)",
  "settings.group.general": "Preferences",
  "settings.group.system": "Kernel & Diagnostics",
  "settings.group.info": "Application",

  "settings.nav.general.label": "General",
  "settings.nav.general.subtitle": "Appearance, language, notification sounds, and timeline display",
  "settings.nav.model.label": "Models & Context",
  "settings.nav.model.subtitle": "Provider endpoints, default model, segment limits & baton",
  "settings.nav.auth.label": "Permissions",
  "settings.nav.auth.subtitle": "Tool approval policy and macOS system permissions",
  "settings.nav.plugins.label": "Plugins & Pi",
  "settings.nav.plugins.subtitle": "UI plugin switches and underlying Tools / Skills / MCP",
  "settings.nav.archive.label": "Trash",
  "settings.nav.archive.subtitle": "Preview, restore, or clear removed chats and history",
  "settings.nav.sop.label": "SOP Kernel & Hub",
  "settings.nav.sop.subtitle": "Workflow state, hub nodes, and manual segment rollover",
  "settings.nav.trails.label": "Trails Memory",
  "settings.nav.trails.subtitle": "trails.log channel health and safety constraints",
  "settings.nav.diag.label": "Diagnostics",
  "settings.nav.diag.subtitle": "TTFT latency, tool call traces, and token usage",
  "settings.nav.about.label": "About",
  "settings.nav.about.subtitle": "Version, local-first privacy principles, notices & links",

  "settings.badge.readonly": "Read-only",
  "settings.badge.fullAuto": "Auto",
  "settings.badge.workspace": "Workspace",

  // General Settings Panel
  "general.appearance.title": "Appearance",
  "general.appearance.desc": "Synchronizes app skin, native Liquid Glass baseplate, and rail contrast. Follows OS appearance by default.",
  "general.appearance.light": "Light",
  "general.appearance.lightDesc": "Light skin & light Liquid Glass",
  "general.appearance.dark": "Dark",
  "general.appearance.darkDesc": "Dark skin & dark Liquid Glass",
  "general.appearance.system": "System",
  "general.appearance.systemDesc": "Follow macOS appearance (Default)",
  "general.appearance.activeLabel": "Active",

  "general.language.title": "Interface Language",
  "general.language.desc":
    "Controls menus, thinking indicators, and default language for newly created partners (English core with Simplified Chinese localization).",
  "general.language.zh": "简体中文",
  "general.language.en": "English",
  "general.language.note": "Tip: Thinking traces, new partner naming, and replies automatically align with your language.",

  "general.sound.title": "Sounds & Alerts",
  "general.sound.desc": "Choose custom chimes for completed chat tasks and scheduled triggers, featuring open-source meditation instruments.",
  "general.sound.enabledLabel": "On",
  "general.sound.mutedLabel": "Muted",
  "general.sound.masterToggle": "Enable notification sounds",
  "general.sound.volume": "Alert volume",
  "general.sound.slotChatTitle": "Chat & Task Completed",
  "general.sound.slotChatDesc": "Plays when a reply or squad task finishes",
  "general.sound.slotScheduleTitle": "Scheduled Tasks & Alerts",
  "general.sound.slotScheduleDesc": "Shared sound for timer alerts & executions",
  "general.sound.pickerForPrefix": "Choosing tone for:",
  "general.sound.pickerHint": "Click any tone to preview · CC0 / Royalty-Free",
  "general.sound.previewBtn": "Preview",
  "general.sound.selectedTag": "Active",

  "general.timeline.title": "Chat Timeline & Date Dividers",
  "general.timeline.desc":
    "WeChat-style daily dividers make scrolling back through weeks of local history effortless.",
  "general.timeline.rule1":
    "Automatic centered day dividers across calendar days (e.g. Today · Dec 8, Tue / Yesterday / Dec 5, Sat)",
  "general.timeline.rule2":
    "Today's bubbles show compact HH:mm; earlier days include the date (e.g. Yesterday 14:25 / Dec 5, 14:25)",
  "general.timeline.rule3":
    "Same-day gaps over 5 minutes show a subtle time stamp; hover any bubble time for exact second-level timestamp",

  // About Settings Panel (WitNote-inspired)
  "about.tagline":
    "A local-first SOP chat workbench: grow reusable AI partners, externalized memory, and controllable workflows as you talk.",
  "about.versionPrefix": "Version",
  "about.sopCoreLabel": "SOP Core",
  "about.platformLabel": "Runtime",
  "about.section.principles": "About & Privacy Principles",
  "about.principle.privacy":
    "No account, no ads, and no tracking. Your chats, personas, and SQLite archives stay on your machine; requests are sent only to the model provider you explicitly configure.",
  "about.principle.architecture":
    "Supports external CLI agents, gateways, and OpenAI-compatible APIs on a layered, plugin-driven architecture with transparent execution traces.",
  "about.principle.safety":
    "Your conversations and local files are never used to train platform models. High-risk file edits or commands are guarded by the local authorization gate and never run silently.",
  "about.section.links": "Links & Licenses",
  "about.link.website": "Official Website",
  "about.link.privacy": "Privacy Policy",
  "about.link.terms": "Terms of Service",
  "about.link.github": "GitHub",
  "about.link.thirdParty": "Third-Party Open Source Notices",
  "about.thirdParty.intro":
    "Tedcub is built with the following open-source projects (see THIRD_PARTY_NOTICES.md for full licenses):",
  "about.draftNotice": "",
  "about.copyright": "© 2026 Hooosberg · Tedcub · MIT License",

  // Rail & Contacts
  "rail.chats": "Chats",
  "rail.contacts": "Contacts",
  "rail.schedules": "Schedules & Reminders",
  "rail.settings": "Settings",

  "contacts.title": "Contacts",
  "contacts.searchPlaceholder": "Search contacts or groups…",
  "contacts.newPartner": "New Partner",
  "contacts.section.partners": "AI Partners",
  "contacts.section.groups": "Group Chats",
  "contacts.emptyList": "No partners yet — start chatting or click + above to create one",
  "contacts.emptyStageTitle": "Select a contact or group",
  "contacts.emptyStageDesc": "Manage all AI partners, edit profiles and notes, or click Message to start chatting anytime.",
  "contacts.sendMessage": "Message",
  "contacts.openGroup": "Open Group",
  "contacts.unfollow": "Unfollow",
  "contacts.unfollowTitle": "Unfollow this partner?",
  "contacts.unfollowDesc": "This partner will be removed from Contacts and Chats. Their profile and full chat history remain safely recoverable in Settings → Archives & Trash.",
  "contacts.unfollowConfirm": "Unfollow",
  "contacts.editProfile": "Edit Profile",
  "contacts.save": "Save",
  "contacts.cancel": "Cancel",
  "contacts.roleLabel": "Role",
  "contacts.bioLabel": "Bio / Notes",
  "contacts.promptLabel": "System Prompt",
  "contacts.groupsLabel": "Shared Groups",
  "contacts.membersLabel": "Members",
  "contacts.sharedBriefLabel": "Shared Brief",
  "contacts.chatClearedHint": "Chat history was cleared from the screen. Clicking Message starts fresh with zero context; you can restore full history anytime in Settings → Archives & Trash.",
  "contacts.createTitle": "Create AI Partner",
  "contacts.createNamePlaceholder": "Partner name (e.g. Maya Brooks · Release Strategist)",
  "contacts.createBioPlaceholder": "Short role description or focus area (optional)",
  "contacts.createSubmit": "Create",

  // Archive / Trash / Global Search
  "archive.tab.trash": "Trash",
  "archive.tab.search": "Chat History Search",
  "archive.trashEmpty": "Trash is empty. Unfollowed partners and cleared chats remain safely stored in chat.db and can be restored with full history anytime.",
  "archive.badge.unfollowed": "Unfollowed",
  "archive.badge.chatCleared": "Chat Deleted",
  "archive.restoreAll": "Restore Partner & History",
  "archive.purge": "Delete Forever",
  "archive.searchPlaceholder": "Search all partners' chat history (leave blank to browse latest 24h day-by-day)…",
  "archive.loadEarlierDay": "Load earlier day / older records",
  "archive.loadMore": "Load next page (up to 50)",
  "archive.windowHint": "Lazy-loaded by 24h day window (max 50 items per batch)",
  "archive.searchEmpty": "No matching chat records in current window",
  "archive.allLoaded": "All records loaded",

  // Attachments & Reader
  "chat.clickToPreview": "Click to preview",
  "chat.zoomImage": "Zoom image",
  "reader.zoomIn": "Zoom in",
  "reader.zoomOut": "Zoom out",
  "reader.zoomReset": "Fit to view",
  "reader.fullscreen": "Fullscreen",

  // History Search
  "history.title": "Search History & Segment Bookmarks",
};

const DICTIONARIES: Record<AppLanguage, Record<I18nKey, string>> = {
  "zh-CN": ZH_CN,
  en: EN,
};

export function translate(lang: AppLanguage, key: I18nKey): string {
  return DICTIONARIES[lang]?.[key] ?? EN[key] ?? key;
}
