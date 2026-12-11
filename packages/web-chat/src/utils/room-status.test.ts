import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRoomActivityStatusMap,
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
