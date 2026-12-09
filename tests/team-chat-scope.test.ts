import assert from "node:assert/strict";
import test from "node:test";
import {
  messageChannelMatches,
  unreadMessageIds,
  visibleMessageReads,
} from "../src/lib/team-chat-scope.ts";

test("whole-club and team channels use distinct message scopes", () => {
  assert.equal(messageChannelMatches({ team_id: null }, "club"), true);
  assert.equal(messageChannelMatches({ team_id: "team-a" }, "club"), false);
  assert.equal(messageChannelMatches({ team_id: "team-b" }, "team-a"), false);
  assert.equal(messageChannelMatches({ team_id: "team-a" }, "team-a"), true);
});

test("read receipts are restricted to loaded message IDs and deduplicated", () => {
  const row = { message_id: "m1", user_id: "u1" };
  assert.deepEqual(visibleMessageReads([row, row, { ...row, message_id: "m2" }], ["m1"]), [row]);
  assert.deepEqual(
    unreadMessageIds(
      [
        { id: "m1", author_id: "u2" },
        { id: "m2", author_id: "u1" },
        { id: "m3", author_id: "u2" },
      ],
      [row],
      "u1",
    ),
    ["m3"],
  );
});
