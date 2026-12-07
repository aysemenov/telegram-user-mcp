---
name: send-message
description: Отправка сообщений и ответов в мессенджерах через Time MCP или Telegram User MCP с правилами подписи "секретарь iNessa", приветствия и роли отправителя. Use when the user asks to send, write, schedule, or reply to a message in Time/тайм or Telegram/телеграм, including prompts like "Отправь сообщение в тайм", "Ответь на сообщение в telegram", "Напиши в Time", "send a message", or "reply in messenger".
---

# Send Message

## Workflow

Use the available messenger tools to deliver the user's message. Prefer direct execution when the recipient and message text are clear.

1. Identify the platform.
   - For Time/тайм, use the Time MCP tools.
   - For Telegram/телеграм, use the configured Telegram User MCP server (`telegram-user`).
   - Prefer Telegram User MCP over the Telegram Bot API MCP. Do not substitute Time for Telegram or Telegram for Time.
   - If the requested MCP is unavailable in the current tool set, state that the specific connector is unavailable and ask the user to connect it or choose another channel.

2. Identify the operation.
   - In Time MCP, use `send_message` for a new message and `reply_to_thread` for a thread reply.
   - In Telegram User MCP, use `send_message` for a new message.
   - To reply in Telegram, use `send_message` with `reply_to` set to the numeric Telegram message id.
   - For a scheduled Time message, use `send_message` with `scheduled_at`.
   - For a scheduled Telegram message, use `send_message` with `schedule` as a Unix timestamp in seconds.
   - For attachments, pass the local file path when the selected MCP supports it. In Telegram User MCP, use the absolute local path in `send_message.file_path` when the connected server exposes that parameter.

3. Resolve the destination.
   - In Time, use explicit identifiers directly: `@username` for DMs, `~channel-name` for channels, or a raw channel ID.
   - In Telegram, use `peer`: `@username`, phone/contact, invite link, `me`, cached numeric id, or signed chat/channel id such as `-12345` or `-1001234567890`.
   - In Time, search users or channels when the user gives a human name or partial channel name.
   - In Telegram, use `resolve_peer` for explicit peer values and `list_dialogs` when the user describes a recent dialog by name.
   - If multiple plausible recipients remain, ask a short clarification before sending.

4. Resolve reply context.
   - If the user provides a post/thread ID, reply to that ID.
   - In Time, inspect mentions, threads, or the named channel to find the relevant post.
   - In Telegram, use `get_messages` for the peer and choose the relevant message id for `reply_to`.
   - If the target message is ambiguous, summarize the candidates briefly and ask which one to answer.

5. Compose the message.
   - If the user did not explicitly say whether to include a greeting or continue the existing dialog without a greeting, ask which style to use before sending.
   - By default, append the signature on a separate final paragraph in italics: `_секретарь iNessa_`.
   - Omit the signature only when the user explicitly asks to send without a signature.
   - When the message includes the `секретарь iNessa` signature, write from iNessa's own voice in feminine grammatical gender.
   - For unsigned messages, write in the user's own voice. Use the sender details and grammatical gender they have specified.
   - Use the selected platform's supported markup for italics. Prefer Markdown `_секретарь iNessa_` for Time and Telegram User MCP unless the tool or user requests another parse mode.

6. Preserve the message.
   - Send the text the user provided without rewriting it unless the user asks for drafting or polishing.
   - If the user asks to draft but not send, produce the draft instead of calling a send tool.
   - If the message text is missing, ask what to send.

7. Handle authentication.
   - In Time, if a tool returns `AUTH_REQUIRED` or `AUTH_EXPIRED`, run the Time MCP `auth` login action and continue after authentication succeeds.
   - In Telegram User MCP, start with `auth_status` when authorization is uncertain.
   - If Telegram login is required, use `auth_send_code`, then `auth_sign_in`, and `auth_check_password` only if 2FA is required.
   - Do not call `export_session` unless the user explicitly asks; treat Telegram sessions, API hashes, login codes, and passwords as secrets.

8. Report the result.
   - After a successful send, answer concisely with the destination and whether it was sent immediately or scheduled.
   - If sending fails, state the concrete blocker and the next action needed.

## Safety

Ask for confirmation before sending messages that are irreversible, high-impact, legally sensitive, financial, security-related, confidential, or addressed to broad channels when the wording or recipient is not obviously intended.
