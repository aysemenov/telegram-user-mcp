import test from "node:test";
import assert from "node:assert/strict";
import { normalizeDialog, normalizeMessage, normalizeUser } from "../src/format.js";

test("normalizes Telegram user without leaking raw object", () => {
  const result = normalizeUser({
    className: "User",
    id: 123,
    firstName: "Ada",
    lastName: "Lovelace",
    username: "ada",
    self: true,
    bot: false,
  });

  assert.equal(result.id, "123");
  assert.equal(result.username, "ada");
  assert.equal(result.firstName, "Ada");
  assert.equal(result.bot, false);
});

test("normalizes message timestamps, ids, and media", () => {
  const result = normalizeMessage({
    id: 10,
    date: 1_700_000_000,
    message: "hello",
    out: true,
    senderId: { toString: () => "42" },
    media: {
      className: "MessageMediaDocument",
      document: { id: { toString: () => "99" }, mimeType: "text/plain" },
    },
  });

  assert.equal(result.date, "2023-11-14T22:13:20.000Z");
  assert.equal(result.senderId, "42");
  assert.equal(result.media.documentId, "99");
  assert.equal(result.hasMedia, true);
});

test("normalizes dialogs with last message", () => {
  const result = normalizeDialog({
    id: { toString: () => "-1001" },
    title: "Team",
    isChannel: true,
    unreadCount: 2,
    entity: { className: "Channel", id: 1, title: "Team" },
    message: { id: 7, message: "latest" },
  });

  assert.equal(result.id, "-1001");
  assert.equal(result.entity.title, "Team");
  assert.equal(result.message.text, "latest");
});
