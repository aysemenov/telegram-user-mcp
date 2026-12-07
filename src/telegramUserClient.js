import {
  loadSession,
  saveSession,
  sessionStatus,
  validateConfig,
} from "./config.js";
import fs from "node:fs";
import { TelegramUserApiError } from "./errors.js";
import {
  normalizeDialog,
  normalizeEntity,
  normalizeMessage,
  normalizeUser,
} from "./format.js";

export class TelegramUserClient {
  constructor(config, options = {}) {
    this.config = config;
    this.TelegramClient = options.TelegramClient;
    this.StringSession = options.StringSession;
    this.Api = options.Api;
    this.passwordUtils = options.passwordUtils;
    this.client = options.client;
    this.pendingLogin = null;
    this.gramPromise = null;
  }

  async authStatus({ verify = true } = {}) {
    const status = {
      configured: Boolean(this.config.apiId && this.config.apiHash),
      apiId: this.config.apiId ?? null,
      ...sessionStatus(this.config),
      connected: Boolean(this.client?.connected),
      authorized: false,
      user: null,
    };

    if (!status.configured || !verify) {
      return status;
    }

    try {
      const client = await this.connect();
      status.connected = Boolean(client.connected);
      status.authorized = await client.checkAuthorization();
      if (status.authorized) {
        status.user = normalizeUser(await client.getMe());
      }
      return status;
    } catch (error) {
      status.error = serializeError(error);
      return status;
    }
  }

  async sendCode({ phoneNumber, forceSms = false }) {
    const client = await this.connect();
    const result = await client.sendCode(this.apiCredentials(), phoneNumber, forceSms);
    this.pendingLogin = {
      phoneNumber,
      phoneCodeHash: result.phoneCodeHash,
    };
    this.saveCurrentSession();

    return {
      phoneNumber,
      phoneCodeHash: result.phoneCodeHash,
      isCodeViaApp: result.isCodeViaApp,
    };
  }

  async signIn({ phoneNumber, phoneCodeHash, phoneCode, twoFactorPassword }) {
    const client = await this.connect();
    const resolvedPhoneNumber = phoneNumber ?? this.pendingLogin?.phoneNumber;
    const resolvedPhoneCodeHash = phoneCodeHash ?? this.pendingLogin?.phoneCodeHash;

    if (!resolvedPhoneNumber || !resolvedPhoneCodeHash) {
      throw new TelegramUserApiError(
        "phone_number and phone_code_hash are required. Call auth_send_code first or pass both values.",
      );
    }

    try {
      await this.ensureGram();
      const result = await client.invoke(
        new this.Api.auth.SignIn({
          phoneNumber: resolvedPhoneNumber,
          phoneCodeHash: resolvedPhoneCodeHash,
          phoneCode,
        }),
      );

      if (result instanceof this.Api.auth.AuthorizationSignUpRequired) {
        return {
          authorized: false,
          signUpRequired: true,
          message:
            "Telegram says this phone number is not registered. Account sign-up is intentionally not implemented.",
        };
      }

      this.pendingLogin = null;
      this.saveCurrentSession();
      return {
        authorized: true,
        user: normalizeUser(result.user),
        sessionSaved: Boolean(this.config.sessionFile),
      };
    } catch (error) {
      if (getErrorMessage(error) === "SESSION_PASSWORD_NEEDED") {
        if (twoFactorPassword) {
          return this.checkPassword({ password: twoFactorPassword });
        }

        return {
          authorized: false,
          requiresPassword: true,
          passwordHint: await this.getPasswordHint(),
        };
      }

      throw wrapError(error);
    }
  }

  async checkPassword({ password }) {
    const client = await this.connect();
    try {
      await this.ensureGram();
      const passwordSrpResult = await client.invoke(new this.Api.account.GetPassword());
      const passwordSrpCheck = await this.passwordUtils.computeCheck(
        passwordSrpResult,
        password,
      );
      const result = await client.invoke(
        new this.Api.auth.CheckPassword({ password: passwordSrpCheck }),
      );

      this.pendingLogin = null;
      this.saveCurrentSession();
      return {
        authorized: true,
        user: normalizeUser(result.user),
        sessionSaved: Boolean(this.config.sessionFile),
      };
    } catch (error) {
      throw wrapError(error);
    }
  }

  async exportSession() {
    const client = await this.connect();
    return {
      session: client.session.save(),
      sessionFile: this.config.sessionFile,
    };
  }

  async getMe() {
    const client = await this.requireAuthorized();
    return normalizeUser(await client.getMe());
  }

  async resolvePeer(peer) {
    const client = await this.requireAuthorized();
    const entity = await client.getEntity(peer);
    return {
      entity: normalizeEntity(entity),
      peerId: await client.getPeerId(peer),
    };
  }

  async listDialogs({ limit = 30, archived, folder, ignorePinned = false } = {}) {
    const client = await this.requireAuthorized();
    const dialogs = await client.getDialogs({
      limit,
      archived,
      folder,
      ignorePinned,
    });

    return {
      total: dialogs.total,
      dialogs: dialogs.map(normalizeDialog),
    };
  }

  async getMessages({
    peer,
    limit = 30,
    offsetId,
    minId,
    maxId,
    search,
    reverse = false,
    ids,
  }) {
    const client = await this.requireAuthorized();
    const messages = await client.getMessages(peer, {
      limit,
      offsetId,
      minId,
      maxId,
      search,
      reverse,
      ids,
    });

    return {
      total: messages.total,
      messages: messages.filter(Boolean).map(normalizeMessage),
    };
  }

  async sendMessage({
    peer,
    message,
    filePath,
    parseMode,
    replyTo,
    linkPreview = true,
    silent = false,
    noforwards = false,
    schedule,
  }) {
    const client = await this.requireAuthorized();
    if (filePath !== undefined) {
      try {
        const fileStat = await fs.promises.stat(filePath);
        if (!fileStat.isFile()) {
          throw new Error("Attachment is not a regular file");
        }
      } catch (error) {
        throw new TelegramUserApiError(
          `Cannot read attachment ${filePath}: ${error.message}`,
        );
      }
    }

    const sent = await client.sendMessage(peer, {
      message,
      file: filePath,
      parseMode,
      replyTo,
      linkPreview,
      silent,
      noforwards,
      schedule,
    });
    this.saveCurrentSession();
    return normalizeMessage(sent);
  }

  async editMessage({ peer, messageId, text, parseMode, linkPreview = true }) {
    const client = await this.requireAuthorized();
    const edited = await client.editMessage(peer, {
      message: messageId,
      text,
      parseMode,
      linkPreview,
    });
    return normalizeMessage(edited);
  }

  async deleteMessages({ peer, messageIds, revoke = true }) {
    const client = await this.requireAuthorized();
    const result = await client.deleteMessages(peer, messageIds, { revoke });
    return result.map((item) => ({
      className: item.className,
      pts: item.pts,
      ptsCount: item.ptsCount,
    }));
  }

  async markAsRead({ peer, messageId, maxId, clearMentions = false }) {
    const client = await this.requireAuthorized();
    return {
      ok: await client.markAsRead(peer, messageId, { maxId, clearMentions }),
    };
  }

  async requireAuthorized() {
    const client = await this.connect();
    if (!(await client.checkAuthorization())) {
      throw new TelegramUserApiError(
        "Telegram user session is not authorized. Call auth_send_code and auth_sign_in first.",
      );
    }
    return client;
  }

  async connect() {
    validateConfig(this.config);
    if (!this.client) {
      await this.ensureGram();
      this.client = new this.TelegramClient(
        new this.StringSession(loadSession(this.config)),
        this.config.apiId,
        this.config.apiHash,
        {
          connectionRetries: this.config.connectionRetries,
          deviceModel: this.config.deviceModel,
          systemVersion: this.config.systemVersion,
          appVersion: this.config.appVersion,
        },
      );
    }

    if (!this.client.connected) {
      await this.client.connect();
    }

    return this.client;
  }

  async ensureGram() {
    if (this.TelegramClient && this.StringSession && this.Api && this.passwordUtils) {
      return;
    }

    if (!this.gramPromise) {
      this.gramPromise = loadGram();
    }

    const gram = await this.gramPromise;
    this.TelegramClient ??= gram.TelegramClient;
    this.StringSession ??= gram.StringSession;
    this.Api ??= gram.Api;
    this.passwordUtils ??= gram.passwordUtils;
  }

  apiCredentials() {
    return {
      apiId: this.config.apiId,
      apiHash: this.config.apiHash,
    };
  }

  saveCurrentSession() {
    if (this.client?.session?.save) {
      saveSession(this.config, this.client.session.save());
    }
  }

  async getPasswordHint() {
    try {
      await this.ensureGram();
      const passwordInfo = await this.client.invoke(new this.Api.account.GetPassword());
      return passwordInfo.hint ?? null;
    } catch {
      return null;
    }
  }
}

async function loadGram() {
  installLocalStorageShim();
  const [{ TelegramClient, Api, password: passwordUtils }, { StringSession }] =
    await Promise.all([import("telegram"), import("telegram/sessions/index.js")]);

  return { TelegramClient, StringSession, Api, passwordUtils };
}

function installLocalStorageShim() {
  const storage = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      get length() {
        return storage.size;
      },
      key(index) {
        return Array.from(storage.keys())[index] ?? null;
      },
      getItem(key) {
        return storage.has(String(key)) ? storage.get(String(key)) : null;
      },
      setItem(key, value) {
        storage.set(String(key), String(value));
      },
      removeItem(key) {
        storage.delete(String(key));
      },
      clear() {
        storage.clear();
      },
    },
  });
}

function wrapError(error) {
  if (error instanceof TelegramUserApiError) {
    return error;
  }

  return new TelegramUserApiError(error.message || String(error), {
    code: error.code ?? error.errorCode,
    data: {
      errorMessage: getErrorMessage(error),
      seconds: error.seconds,
    },
  });
}

function getErrorMessage(error) {
  return error?.errorMessage || error?.message;
}

function serializeError(error) {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}
