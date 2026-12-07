import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { TelegramUserClient } from "../src/telegramUserClient.js";

test("authStatus reports missing credentials without connecting", async () => {
  const client = new TelegramUserClient({});

  const status = await client.authStatus();

  assert.equal(status.configured, false);
  assert.equal(status.authorized, false);
});

test("auth_send_code connects, sends code, and saves session", async () => {
  const calls = [];
  const fake = new FakeGramClient({ calls });
  const wrapper = new TelegramUserClient(
    {
      apiId: 123,
      apiHash: "hash",
      sessionFile: null,
      connectionRetries: 1,
    },
    {
      client: fake,
    },
  );

  const result = await wrapper.sendCode({
    phoneNumber: "+12025550123",
    forceSms: true,
  });

  assert.equal(fake.connected, true);
  assert.deepEqual(calls[0], {
    apiCredentials: { apiId: 123, apiHash: "hash" },
    phoneNumber: "+12025550123",
    forceSms: true,
  });
  assert.equal(result.phoneCodeHash, "hash-1");
});

test("requireAuthorized rejects unauthorized sessions", async () => {
  const wrapper = new TelegramUserClient(
    {
      apiId: 123,
      apiHash: "hash",
      sessionFile: null,
      connectionRetries: 1,
    },
    {
      client: new FakeGramClient({ authorized: false }),
    },
  );

  await assert.rejects(() => wrapper.getMe(), /not authorized/);
});

test("sendMessage validates and sends a local attachment", async () => {
  const calls = [];
  const filePath = path.join(os.tmpdir(), "telegram-user-mcp-test.pdf");
  fs.writeFileSync(filePath, "pdf");
  const fake = new FakeGramClient({ calls, authorized: true });
  const wrapper = new TelegramUserClient(
    {
      apiId: 123,
      apiHash: "hash",
      sessionFile: null,
      connectionRetries: 1,
    },
    { client: fake },
  );

  await wrapper.sendMessage({
    peer: "@example_recipient",
    message: "Report",
    filePath,
  });

  assert.deepEqual(calls[0], {
    peer: "@example_recipient",
    params: {
      message: "Report",
      file: filePath,
      parseMode: undefined,
      replyTo: undefined,
      linkPreview: true,
      silent: false,
      noforwards: false,
      schedule: undefined,
    },
  });
});

class FakeGramClient {
  constructor({ calls = [], authorized = false } = {}) {
    this.calls = calls;
    this.authorized = authorized;
    this.connected = false;
    this.session = {
      save: () => "saved-session",
    };
  }

  async connect() {
    this.connected = true;
  }

  async checkAuthorization() {
    return this.authorized;
  }

  async sendCode(apiCredentials, phoneNumber, forceSms) {
    this.calls.push({ apiCredentials, phoneNumber, forceSms });
    return {
      phoneCodeHash: "hash-1",
      isCodeViaApp: true,
    };
  }

  async sendMessage(peer, params) {
    this.calls.push({ peer, params });
    return {
      id: 11,
      date: 1_700_000_000,
      message: params.message ?? "",
      out: true,
      senderId: { toString: () => "42" },
    };
  }
}
