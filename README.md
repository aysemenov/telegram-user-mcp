# Telegram User MCP Server

Локальный MCP для **личного аккаунта Telegram**, версия **0.1.2**.
Работает через MTProto / GramJS. Для Codex устанавливайте сервер вместе с навыком
`send-message` из папки `skills/send-message`. Навык входит в архив релиза.

- [Установка и подключение на русском](docs/INSTALL.md)
- [История изменений](CHANGELOG.md)

MCP server for a full Telegram user account via MTProto, powered by GramJS.
This is different from the Telegram Bot API server: it logs in as your Telegram
account and can read/send in dialogs visible to that account.

## What Is Implemented

Auth tools:

- `auth_status` checks MTProto credentials and session authorization.
- `auth_send_code` sends a Telegram login code to your phone.
- `auth_sign_in` completes login with the code and optionally 2FA password.
- `auth_check_password` completes login when 2FA is required.
- `export_session` returns the current GramJS `StringSession`.

Account tools:

- `get_me` returns the signed-in user.
- `resolve_peer` resolves a username/id/contact/invite into a Telegram entity.
- `list_dialogs` lists dialogs visible to the account.
- `get_messages` reads recent or searched messages from a peer.
- `send_message` sends text or a local attachment as the account. Supply `file_path` to attach a file and `message` to add a caption.
- `edit_message` edits a message.
- `delete_messages` deletes messages.
- `mark_as_read` marks a peer/messages as read.

## Security Notes

The saved `StringSession` grants access to your Telegram account. Treat it like
a password:

- Keep `TELEGRAM_SESSION_FILE` outside any repository.
- Keep file permissions private (`0600`).
- Do not paste real `api_hash`, login codes, passwords, or sessions into chat.
- Use a separate Telegram account if you want to isolate automation risk.

Telegram may rate-limit or flag unusual automation. Use this server for your own
account and follow Telegram's Terms of Service.

## Setup

For Codex, install the server and the bundled `send-message` skill together. Follow the [skill installation step](docs/INSTALL.md#install-skill).

Install dependencies:

```bash
npm ci
```

Create a Telegram application:

1. Open [my.telegram.org](https://my.telegram.org/).
2. Log in with your Telegram account.
3. Open "API development tools".
4. Create an app and copy `api_id` and `api_hash`.

Set environment variables:

```bash
export TELEGRAM_API_ID="123456"
export TELEGRAM_API_HASH="your-api-hash"
export TELEGRAM_SESSION_FILE="$HOME/.config/telegram-user-mcp/session.txt"
```

Run tests:

```bash
npm test
```

## Login Flow

Call these MCP tools in order:

1. `auth_status`
2. `auth_send_code` with `phone_number`, for example `+12025550123`
3. `auth_sign_in` with:
   - `phone_number`
   - `phone_code_hash` returned by `auth_send_code`
   - `phone_code` received in Telegram
4. If `auth_sign_in` returns `requiresPassword: true`, call
   `auth_check_password` with your Telegram 2FA password.

After successful login, the server writes the `StringSession` to
`TELEGRAM_SESSION_FILE`. Future starts reuse it automatically.

## Peer Values

Most tools accept `peer`, which can be:

- `me`
- `@username`
- a phone number from your contacts
- an invite link
- a cached numeric id
- a signed chat/channel id, such as `-12345` or `-1001234567890`

Use `list_dialogs` or `resolve_peer` when unsure.

## Run With Inspector

```bash
TELEGRAM_API_ID="123456" \
TELEGRAM_API_HASH="your-api-hash" \
TELEGRAM_SESSION_FILE="$HOME/.config/telegram-user-mcp/session.txt" \
npm run inspect
```

## MCP Client Config Example

Use an absolute path because most MCP clients launch servers from another
working directory:

```json
{
  "mcpServers": {
    "telegram-user": {
      "command": "node",
      "args": [
        "/ABSOLUTE/PATH/telegram-user-mcp/src/index.js"
      ],
      "env": {
        "TELEGRAM_API_ID": "123456",
        "TELEGRAM_API_HASH": "your-api-hash",
        "TELEGRAM_SESSION_FILE": "~/.config/telegram-user-mcp/session.txt"
      }
    }
  }
}
```

## Notes And Limits

- This server does not create new Telegram accounts. If Telegram reports
  sign-up is required, register manually in an official client first.
- Incoming messages include basic media metadata. Media downloads are not supported.
- `get_messages` works per peer. Global search can be added with raw MTProto
  `messages.SearchGlobal` if needed.

## Release Packaging

From a committed Git checkout, run `python3 scripts/package-release.py`.
The script packages only the allowlisted files from that commit into `release/`,
with a build manifest and SHA-256 checksums. Local configuration, installed
dependencies and user sessions are excluded. See [release notes](docs/RELEASE.md).
