#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { loadConfig } from "./config.js";
import { TelegramUserApiError, TelegramUserConfigError } from "./errors.js";
import { TelegramUserClient } from "./telegramUserClient.js";

const config = loadConfig();
const client = new TelegramUserClient(config);

const server = new McpServer({
  name: "telegram-user",
  version: "0.1.2",
});

const peerSchema = z
  .union([z.string().min(1), z.number().int()])
  .describe(
    "Telegram entity: username, phone/contact, invite link, 'me', cached numeric id, -chat id, or -100channel id.",
  );

const parseModeSchema = z
  .enum(["md", "markdown", "html"])
  .optional()
  .describe("GramJS parse mode. Omit for default markdown parsing.");

server.registerTool(
  "auth_status",
  {
    title: "Telegram User Auth Status",
    description:
      "Check whether MTProto credentials and a user session are configured and authorized.",
    inputSchema: {
      verify: z
        .boolean()
        .default(true)
        .describe("Connect to Telegram and check whether the session is authorized."),
    },
  },
  safeTool(async ({ verify }) => jsonResult(await client.authStatus({ verify }))),
);

server.registerTool(
  "auth_send_code",
  {
    title: "Send Telegram Login Code",
    description:
      "Send a login code to a phone number. Use auth_sign_in with the returned phoneCodeHash.",
    inputSchema: {
      phone_number: z
        .string()
        .min(5)
        .describe("Phone number in international format, for example +12025550123."),
      force_sms: z
        .boolean()
        .default(false)
        .describe("Ask Telegram to send the code by SMS when possible."),
    },
  },
  safeTool(async ({ phone_number, force_sms }) =>
    jsonResult(
      await client.sendCode({
        phoneNumber: phone_number,
        forceSms: force_sms,
      }),
    ),
  ),
);

server.registerTool(
  "auth_sign_in",
  {
    title: "Sign In Telegram User",
    description:
      "Complete phone-code login. If 2FA is enabled, pass two_factor_password or call auth_check_password after this returns requiresPassword.",
    inputSchema: {
      phone_number: z
        .string()
        .min(5)
        .optional()
        .describe("Phone number used in auth_send_code. Optional if the same MCP process still has pending login state."),
      phone_code_hash: z
        .string()
        .min(1)
        .optional()
        .describe("phoneCodeHash returned by auth_send_code. Optional if pending login state exists."),
      phone_code: z.string().min(1).describe("Login code received in Telegram."),
      two_factor_password: z
        .string()
        .optional()
        .describe("2FA password, if the account has one."),
    },
  },
  safeTool(async ({ phone_number, phone_code_hash, phone_code, two_factor_password }) =>
    jsonResult(
      await client.signIn({
        phoneNumber: phone_number,
        phoneCodeHash: phone_code_hash,
        phoneCode: phone_code,
        twoFactorPassword: two_factor_password,
      }),
    ),
  ),
);

server.registerTool(
  "auth_check_password",
  {
    title: "Check Telegram 2FA Password",
    description: "Complete Telegram login when auth_sign_in returned requiresPassword.",
    inputSchema: {
      password: z.string().min(1).describe("Telegram 2FA password."),
    },
  },
  safeTool(async ({ password }) =>
    jsonResult(await client.checkPassword({ password })),
  ),
);

server.registerTool(
  "export_session",
  {
    title: "Export Telegram String Session",
    description:
      "Return the current GramJS StringSession. Treat it like a password; it grants access to the Telegram account.",
    inputSchema: {},
  },
  safeTool(async () => jsonResult(await client.exportSession())),
);

server.registerTool(
  "get_me",
  {
    title: "Get Telegram User",
    description: "Return the signed-in Telegram user.",
    inputSchema: {},
  },
  safeTool(async () => jsonResult(await client.getMe())),
);

server.registerTool(
  "resolve_peer",
  {
    title: "Resolve Telegram Peer",
    description: "Resolve a username/id/contact/invite into a Telegram entity and peer id.",
    inputSchema: {
      peer: peerSchema,
    },
  },
  safeTool(async ({ peer }) => jsonResult(await client.resolvePeer(peer))),
);

server.registerTool(
  "list_dialogs",
  {
    title: "List Telegram Dialogs",
    description: "List recent Telegram dialogs visible to the signed-in user account.",
    inputSchema: {
      limit: z
        .number()
        .int()
        .min(1)
        .max(100)
        .default(30)
        .describe("Maximum number of dialogs to fetch."),
      archived: z
        .boolean()
        .optional()
        .describe("true for archived dialogs, false for unarchived only, omitted for all."),
      folder: z
        .number()
        .int()
        .optional()
        .describe("Telegram folder id. Folder 1 is usually archived."),
      ignore_pinned: z
        .boolean()
        .default(false)
        .describe("Exclude pinned dialogs from the result."),
    },
  },
  safeTool(async ({ limit, archived, folder, ignore_pinned }) =>
    jsonResult(
      await client.listDialogs({
        limit,
        archived,
        folder,
        ignorePinned: ignore_pinned,
      }),
    ),
  ),
);

server.registerTool(
  "get_messages",
  {
    title: "Get Telegram Messages",
    description: "Read recent or searched messages from a Telegram peer.",
    inputSchema: {
      peer: peerSchema,
      limit: z
        .number()
        .int()
        .min(1)
        .max(100)
        .default(30)
        .describe("Maximum number of messages to fetch."),
      offset_id: z
        .number()
        .int()
        .optional()
        .describe("Return messages older than this message id."),
      min_id: z
        .number()
        .int()
        .optional()
        .describe("Exclude messages with id lower than or equal to this id."),
      max_id: z
        .number()
        .int()
        .optional()
        .describe("Exclude messages with id higher than or equal to this id."),
      search: z.string().optional().describe("Search query within this peer."),
      reverse: z
        .boolean()
        .default(false)
        .describe("Return from oldest to newest instead of newest to oldest."),
      ids: z
        .union([z.number().int(), z.array(z.number().int())])
        .optional()
        .describe("Specific message id or ids to fetch."),
    },
  },
  safeTool(async ({ peer, limit, offset_id, min_id, max_id, search, reverse, ids }) =>
    jsonResult(
      await client.getMessages({
        peer,
        limit,
        offsetId: offset_id,
        minId: min_id,
        maxId: max_id,
        search,
        reverse,
        ids,
      }),
    ),
  ),
);

server.registerTool(
  "send_message",
  {
    title: "Send Telegram User Message",
    description: "Send a text message or local file as the signed-in Telegram user account.",
    inputSchema: {
      peer: peerSchema,
      message: z
        .string()
        .optional()
        .describe(
          "Message text or attachment caption. Required when file_path is omitted.",
        ),
      file_path: z
        .string()
        .min(1)
        .optional()
        .describe("Absolute local file path to attach to the message."),
      parse_mode: parseModeSchema,
      reply_to: z.number().int().optional().describe("Message id to reply to."),
      link_preview: z
        .boolean()
        .default(true)
        .describe("Whether Telegram should show link previews."),
      silent: z.boolean().default(false).describe("Send without notification."),
      noforwards: z
        .boolean()
        .default(false)
        .describe("Prevent forwarding/saving where Telegram supports it."),
      schedule: z
        .number()
        .int()
        .optional()
        .describe("Unix timestamp in seconds for scheduled sending."),
    },
  },
  safeTool(
    async ({
      peer,
      message,
      file_path,
      parse_mode,
      reply_to,
      link_preview,
      silent,
      noforwards,
      schedule,
    }) => {
      if (!message && !file_path) {
        throw new Error("message is required when file_path is omitted");
      }

      return jsonResult(
        await client.sendMessage({
          peer,
          message,
          filePath: file_path,
          parseMode: parse_mode,
          replyTo: reply_to,
          linkPreview: link_preview,
          silent,
          noforwards,
          schedule,
        }),
      );
    },
  ),
);

server.registerTool(
  "edit_message",
  {
    title: "Edit Telegram Message",
    description: "Edit a message as the signed-in Telegram user account.",
    inputSchema: {
      peer: peerSchema,
      message_id: z.number().int().describe("Message id to edit."),
      text: z.string().min(1).describe("New message text."),
      parse_mode: parseModeSchema,
      link_preview: z
        .boolean()
        .default(true)
        .describe("Whether Telegram should show link previews."),
    },
  },
  safeTool(async ({ peer, message_id, text, parse_mode, link_preview }) =>
    jsonResult(
      await client.editMessage({
        peer,
        messageId: message_id,
        text,
        parseMode: parse_mode,
        linkPreview: link_preview,
      }),
    ),
  ),
);

server.registerTool(
  "delete_messages",
  {
    title: "Delete Telegram Messages",
    description: "Delete messages in a Telegram peer.",
    inputSchema: {
      peer: peerSchema,
      message_ids: z.array(z.number().int()).min(1).describe("Message ids to delete."),
      revoke: z
        .boolean()
        .default(true)
        .describe("Delete for everyone where Telegram supports it."),
    },
  },
  safeTool(async ({ peer, message_ids, revoke }) =>
    jsonResult(
      await client.deleteMessages({
        peer,
        messageIds: message_ids,
        revoke,
      }),
    ),
  ),
);

server.registerTool(
  "mark_as_read",
  {
    title: "Mark Telegram Peer As Read",
    description: "Mark a Telegram peer or messages as read.",
    inputSchema: {
      peer: peerSchema,
      message_id: z
        .union([z.number().int(), z.array(z.number().int())])
        .optional()
        .describe("Specific message id or ids to mark as read."),
      max_id: z
        .number()
        .int()
        .optional()
        .describe("Mark messages up to this id as read."),
      clear_mentions: z
        .boolean()
        .default(false)
        .describe("Clear mention badge for this peer."),
    },
  },
  safeTool(async ({ peer, message_id, max_id, clear_mentions }) =>
    jsonResult(
      await client.markAsRead({
        peer,
        messageId: message_id,
        maxId: max_id,
        clearMentions: clear_mentions,
      }),
    ),
  ),
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

function safeTool(handler) {
  return async (args, extra) => {
    try {
      return await handler(args ?? {}, extra);
    } catch (error) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: serializeError(error),
          },
        ],
      };
    }
  };
}

function jsonResult(value) {
  return textResult(JSON.stringify(value, null, 2));
}

function textResult(text) {
  return {
    content: [
      {
        type: "text",
        text,
      },
    ],
  };
}

function serializeError(error) {
  if (error instanceof TelegramUserConfigError) {
    return error.message;
  }

  if (error instanceof TelegramUserApiError) {
    const details =
      error.data === undefined || error.data === null
        ? ""
        : `\n${JSON.stringify(error.data, null, 2)}`;
    return `${error.message}${details}`;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
