import fs from "node:fs";
import path from "node:path";
import { TelegramUserConfigError } from "./errors.js";

const DEFAULT_SESSION_FILE = "~/.config/telegram-user-mcp/session.txt";

export function loadConfig(env = process.env) {
  return {
    apiId: parseApiId(env.TELEGRAM_API_ID),
    apiHash: env.TELEGRAM_API_HASH,
    session: env.TELEGRAM_SESSION,
    sessionFile: expandHome(env.TELEGRAM_SESSION_FILE || DEFAULT_SESSION_FILE),
    deviceModel: env.TELEGRAM_DEVICE_MODEL || "Codex MCP",
    systemVersion: env.TELEGRAM_SYSTEM_VERSION || process.platform,
    appVersion: env.TELEGRAM_APP_VERSION || "0.1.1",
    connectionRetries: parseInteger(env.TELEGRAM_CONNECTION_RETRIES, 5),
  };
}

export function validateConfig(config) {
  if (!config.apiId) {
    throw new TelegramUserConfigError("Set TELEGRAM_API_ID.");
  }

  if (!config.apiHash) {
    throw new TelegramUserConfigError("Set TELEGRAM_API_HASH.");
  }
}

export function loadSession(config) {
  if (config.session) {
    return config.session.trim();
  }

  if (config.sessionFile && fs.existsSync(config.sessionFile)) {
    return fs.readFileSync(config.sessionFile, "utf8").trim();
  }

  return "";
}

export function saveSession(config, session) {
  if (!config.sessionFile) {
    return;
  }

  fs.mkdirSync(path.dirname(config.sessionFile), { recursive: true });
  fs.writeFileSync(config.sessionFile, `${session}\n`, { mode: 0o600 });
}

export function sessionStatus(config) {
  return {
    hasSessionEnv: Boolean(config.session),
    sessionFile: config.sessionFile,
    hasSessionFile: Boolean(config.sessionFile && fs.existsSync(config.sessionFile)),
  };
}

function parseApiId(value) {
  if (value === undefined || value === "") {
    return undefined;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new TelegramUserConfigError("TELEGRAM_API_ID must be a positive integer.");
  }

  return parsed;
}

function parseInteger(value, fallback) {
  if (value === undefined || value === "") {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed)) {
    return fallback;
  }

  return parsed;
}

function expandHome(value) {
  if (!value || value === "~") {
    return process.env.HOME || value;
  }

  if (value.startsWith("~/")) {
    return path.join(process.env.HOME || "", value.slice(2));
  }

  return value;
}
