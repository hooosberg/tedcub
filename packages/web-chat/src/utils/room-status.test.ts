import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRoomActivityStatusMap,
  computeScrollIntoContainerTop,
  resolveSidebarRevealPlan,
  resolveTerminalUnreadStatus,
  selectCollapsedPinnedRooms,
  sortSidebarRooms,
} from "./room-status";

test("resolveTerminalUnreadStatus marks awaiting_reply even when viewing the active room", () => {
  assert.equal(
    resolveTerminalUnreadStatus({ status: "completed", isViewingNow: true }),
    "awaiting_reply",
  );
  assert.equal(
    resolveTerminalUnreadStatus({ status: "completed", isViewingNow: false }),
    "awaiting_reply",
  );
  assert.equal(
    resolveTerminalUnreadStatus({ status: "error", isViewingNow: true }),
    "error",
  );
  assert.equal(
    resolveTerminalUnreadStatus({ status: "error", isViewingNow: false }),
    "error",
  );
});

test("resolveTerminalUnreadStatus does not mark foreground manual abort, but marks background partial abort", () => {
  assert.equal(
    resolveTerminalUnreadStatus({
      status: "aborted",
      isViewingNow: true,
      partialSaved: true,
    }),
    null,
  );
  assert.equal(
    resolveTerminalUnreadStatus({
      status: "aborted",
      isViewingNow: false,
      partialSaved: true,
    }),
    "awaiting_reply",
  );
  assert.equal(
    resolveTerminalUnreadStatus({
      status: "aborted",
      isViewingNow: false,
      partialSaved: false,
    }),
    null,
  );
});

test("buildRoomActivityStatusMap prioritizes live typing/approval over unread and reveals awaiting_reply after turn ends", () => {
  const whileRunning = buildRoomActivityStatusMap(
    { room_a: "typing" },
    { room_a: "awaiting_reply", room_b: "awaiting_reply" },
  );
  assert.equal(whileRunning.room_a, "typing");
  assert.equal(whileRunning.room_b, "awaiting_reply");

  const afterComplete = buildRoomActivityStatusMap(
    {},
    { room_a: "awaiting_reply", room_b: "awaiting_reply" },
  );
  assert.equal(afterComplete.room_a, "awaiting_reply");
  assert.equal(afterComplete.room_b, "awaiting_reply");

  const afterAcknowledge = buildRoomActivityStatusMap({}, { room_b: "awaiting_reply" });
  assert.equal(afterAcknowledge.room_a, undefined);
  assert.equal(afterAcknowledge.room_b, "awaiting_reply");
});

test("sortSidebarRooms and selectCollapsedPinnedRooms preserve awaiting_reply priority", () => {
  const rooms = [
    { id: "r1", pinned: true, pinnedAt: "2026-12-11T01:00:00Z", updatedAt: "2026-12-11T01:00:00Z" },
    { id: "r2", pinned: true, pinnedAt: "2026-12-11T02:00:00Z", updatedAt: "2026-12-11T02:00:00Z" },
    { id: "r3", pinned: true, pinnedAt: "2026-12-11T03:00:00Z", updatedAt: "2026-12-11T03:00:00Z" },
  ];
  const collapsed = selectCollapsedPinnedRooms(rooms, {
    activeRoomId: "r1",
    roomStatusMap: { r2: "awaiting_reply" },
    limit: 2,
  });
  assert.deepEqual(
    collapsed.map((r) => r.id),
    ["r1", "r2"],
  );

  const sorted = sortSidebarRooms(
    [
      { id: "idle_newer", updatedAt: "2026-12-11T05:00:00Z" },
      { id: "typing_older", updatedAt: "2026-12-11T01:00:00Z" },
    ],
    { roomStatusMap: { typing_older: "typing" } },
  );
  assert.deepEqual(
    sorted.map((r) => r.id),
    ["typing_older", "idle_newer"],
  );
});

test("resolveSidebarRevealPlan only scrolls when pendingRoomId is set and never after cleared", () => {
  assert.deepEqual(
    resolveSidebarRevealPlan({
      pendingRoomId: null,
      activeRoomId: "r1",
      draftMode: false,
      totalMainRooms: 10,
      pinnedRoomIds: ["r1"],
      unpinnedRoomIds: ["r2", "r3"],
      visibleLimit: 50,
      pageSize: 50,
    }),
    { action: "clear" },
  );

  assert.deepEqual(
    resolveSidebarRevealPlan({
      pendingRoomId: "r1",
      activeRoomId: "r1",
      draftMode: false,
      totalMainRooms: 0,
      pinnedRoomIds: [],
      unpinnedRoomIds: [],
      visibleLimit: 50,
      pageSize: 50,
    }),
    { action: "noop" },
  );

  assert.deepEqual(
    resolveSidebarRevealPlan({
      pendingRoomId: "r60",
      activeRoomId: "r60",
      draftMode: false,
      totalMainRooms: 80,
      pinnedRoomIds: [],
      unpinnedRoomIds: Array.from({ length: 80 }, (_, i) => `r${i}`),
      visibleLimit: 50,
      pageSize: 50,
    }),
    { action: "expand", nextVisibleLimit: 110 },
  );

  assert.deepEqual(
    resolveSidebarRevealPlan({
      pendingRoomId: "r60",
      activeRoomId: "r60",
      draftMode: false,
      totalMainRooms: 80,
      pinnedRoomIds: [],
      unpinnedRoomIds: Array.from({ length: 80 }, (_, i) => `r${i}`),
      visibleLimit: 110,
      pageSize: 50,
    }),
    { action: "scroll", roomId: "r60" },
  );
});

test("computeScrollIntoContainerTop minimally adjusts scrollTop within visible bounds", () => {
  assert.equal(
    computeScrollIntoContainerTop({
      scrollTop: 300,
      containerTop: 100,
      containerBottom: 500,
      itemTop: 200,
      itemBottom: 250,
    }),
    null,
  );
  assert.equal(
    computeScrollIntoContainerTop({
      scrollTop: 300,
      containerTop: 100,
      containerBottom: 500,
      itemTop: 60,
      itemBottom: 110,
    }),
    260,
  );
  assert.equal(
    computeScrollIntoContainerTop({
      scrollTop: 300,
      containerTop: 100,
      containerBottom: 500,
      itemTop: 480,
      itemBottom: 540,
    }),
    340,
  );
  assert.equal(
    computeScrollIntoContainerTop({
      scrollTop: 300,
      containerTop: 0,
      containerBottom: 0,
      itemTop: -20,
      itemBottom: 20,
    }),
    null,
  );
});
