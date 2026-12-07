export class TelegramUserConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = "TelegramUserConfigError";
  }
}

export class TelegramUserApiError extends Error {
  constructor(message, { code, data } = {}) {
    super(message);
    this.name = "TelegramUserApiError";
    this.code = code;
    this.data = data;
  }
}
