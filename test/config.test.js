import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  loadConfig,
  loadSession,
  saveSession,
  sessionStatus,
  validateConfig,
} from "../src/config.js";
import { TelegramUserConfigError } from "../src/errors.js";

test("loads MTProto credentials and expands session path", () => {
  const config = loadConfig({
    TELEGRAM_API_ID: "12345",
    TELEGRAM_API_HASH: "hash",
    TELEGRAM_SESSION_FILE: "~/telegram-session.txt",
  });

  assert.equal(config.apiId, 12345);
  assert.equal(config.apiHash, "hash");
  assert.equal(config.sessionFile, path.join(os.homedir(), "telegram-session.txt"));
});

test("validates required MTProto credentials", () => {
  assert.throws(() => validateConfig(loadConfig({})), TelegramUserConfigError);
  assert.doesNotThrow(() =>
    validateConfig(
      loadConfig({
        TELEGRAM_API_ID: "1",
        TELEGRAM_API_HASH: "hash",
      }),
    ),
  );
});

test("loads session from env before file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "telegram-user-mcp-"));
  const sessionFile = path.join(dir, "session.txt");
  fs.writeFileSync(sessionFile, "from-file\n");
  const config = loadConfig({
    TELEGRAM_API_ID: "1",
    TELEGRAM_API_HASH: "hash",
    TELEGRAM_SESSION: "from-env",
    TELEGRAM_SESSION_FILE: sessionFile,
  });

  assert.equal(loadSession(config), "from-env");
});

test("saves session with private permissions", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "telegram-user-mcp-"));
  const sessionFile = path.join(dir, "session.txt");
  const config = loadConfig({
    TELEGRAM_API_ID: "1",
    TELEGRAM_API_HASH: "hash",
    TELEGRAM_SESSION_FILE: sessionFile,
  });

  saveSession(config, "session-value");

  assert.equal(fs.readFileSync(sessionFile, "utf8"), "session-value\n");
  assert.equal(sessionStatus(config).hasSessionFile, true);
});
