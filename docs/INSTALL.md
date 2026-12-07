# Установка Telegram User MCP 0.1.2

Это сервер для личного аккаунта Telegram, работающий через stdio.
Для установки нужны Node.js 22 или новее, npm и доступ к Telegram.
Архив релиза универсальный: Node.js и `node_modules` в него не входят.

## 1. Установите зависимости

Скачайте `telegram-user-mcp-0.1.2.zip` из раздела Releases и распакуйте в постоянную
папку. Либо клонируйте репозиторий и переключитесь на тег `v0.1.2`.
Откройте терминал в папке проекта и выполните:

```sh
npm ci
npm test
```

<a id="install-skill"></a>

## 2. Установите навык Codex вместе с сервером

Для установки в Codex нужны оба компонента. Сервер предоставляет инструменты Telegram, а навык `send-message` задаёт правила выбора адресата, ответа и оформления сообщения. Папка `skills/send-message` входит и в репозиторий, и в архив релиза.

На macOS и Linux выполните из корня распакованного проекта или клона Git следующие команды.

```sh
skills_dir="${CODEX_HOME:-$HOME/.codex}/skills"
mkdir -p "$skills_dir"
if [ ! -e "$skills_dir/send-message" ]; then
  cp -R skills/send-message "$skills_dir/"
fi
test -f "$skills_dir/send-message/SKILL.md"
```

На Windows скопируйте папку `skills/send-message` целиком в `%USERPROFILE%\.codex\skills\`. Если задана переменная `CODEX_HOME`, используйте папку `skills` внутри неё. Если у вас уже установлен персонализированный `send-message`, используйте имеющуюся копию.

После настройки Telegram попросите в Codex `$send-message` подготовить черновик сообщения в Telegram.

## 3. Создайте собственные настройки Telegram

На [my.telegram.org](https://my.telegram.org/) откройте API development tools,
создайте своё приложение и получите `api_id` и `api_hash`.

Создайте папку **вне проекта**, например `~/.config/telegram-user-mcp`.
Скопируйте туда `.env.example` под именем `credentials.env` и замените
`TELEGRAM_API_ID` и `TELEGRAM_API_HASH` собственными значениями.
Путь сессии можно оставить таким:

```dotenv
TELEGRAM_SESSION_FILE=~/.config/telegram-user-mcp/session.txt
```

На macOS/Linux ограничьте доступ к настройкам:

```sh
chmod 700 ~/.config/telegram-user-mcp
chmod 600 ~/.config/telegram-user-mcp/credentials.env
```

В Windows выберите папку своего профиля и ограничьте доступ средствами ОС.
Значение `~` в `TELEGRAM_SESSION_FILE` сервер разворачивает в домашнюю папку.

## 4. Подключите MCP

Узнайте полный путь к Node: `command -v node` на macOS/Linux или `where.exe node`
на Windows. В примерах ниже замените все пути `/ABSOLUTE/PATH/...` на реальные
абсолютные пути своего компьютера. Для Windows в TOML можно использовать `/`
вместо обратной косой черты, например `C:/path/to/...`.

В `~/.codex/config.toml`:

```toml
[mcp_servers.telegram-user]
command = "/ABSOLUTE/PATH/TO/node"
args = ["--env-file=/ABSOLUTE/PATH/TO/credentials.env", "/ABSOLUTE/PATH/TO/telegram-user-mcp/src/index.js"]
cwd = "/ABSOLUTE/PATH/TO/telegram-user-mcp"
startup_timeout_sec = 30
tool_timeout_sec = 60
```

Для MCP-клиента с конфигурацией JSON:

```json
{
  "mcpServers": {
    "telegram-user": {
      "command": "/ABSOLUTE/PATH/TO/node",
      "args": [
        "--env-file=/ABSOLUTE/PATH/TO/credentials.env",
        "/ABSOLUTE/PATH/TO/telegram-user-mcp/src/index.js"
      ]
    }
  }
}
```

Если после сохранения инструменты не появились, перезапустите MCP-подключение
или клиент. Сервер не загружает файл `.env` автоматически: его читает Node
через параметр `--env-file`.

## 5. Войдите под своим аккаунтом

Последовательно вызовите инструменты:

1. `auth_status`: до первого входа `authorized` будет `false`.
2. `auth_send_code` со своим `phone_number` в международном формате.
3. `auth_sign_in` с `phone_code` из Telegram. При необходимости передайте
   `phone_number` и `phone_code_hash` из предыдущего шага.
4. Если вернулось `requiresPassword: true`, вызовите `auth_check_password`.
5. Проверьте `get_me` и `list_dialogs`.

После входа сессия сохранится в `TELEGRAM_SESSION_FILE`, повторный код при каждом
запуске не нужен. Файлы `credentials.env` и `session.txt`, коды и пароль 2FA
не публикуйте и не пересылайте. Экспорт сессии возвращает секрет доступа к аккаунту;
для обычной работы этот инструмент не нужен.

## Возможности

Сервер предоставляет 13 инструментов: `auth_status`, `auth_send_code`,
`auth_sign_in`, `auth_check_password`, `export_session`, `get_me`, `resolve_peer`,
`list_dialogs`, `get_messages`, `send_message`, `edit_message`, `delete_messages`,
`mark_as_read`.

Для ответа в Telegram передайте в `send_message` числовой `reply_to`;
для отложенной отправки — `schedule` в Unix-секундах.
Чтобы отправить файл, передайте в `send_message` абсолютный путь `file_path`.
Текст `message` станет подписью к файлу. Поиск сообщений работает внутри выбранного диалога.
