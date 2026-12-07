export function normalizeUser(user) {
  if (!user) {
    return null;
  }

  return compactObject({
    className: user.className,
    id: toStringId(user.id),
    self: user.self,
    bot: user.bot,
    username: user.username ?? null,
    firstName: user.firstName ?? null,
    lastName: user.lastName ?? null,
    displayName: displayName(user),
    verified: user.verified,
    premium: user.premium,
    scam: user.scam,
    fake: user.fake,
  });
}

export function normalizeEntity(entity) {
  if (!entity) {
    return null;
  }

  if (entity.className === "User") {
    return normalizeUser(entity);
  }

  return compactObject({
    className: entity.className,
    id: toStringId(entity.id),
    title: entity.title ?? null,
    username: entity.username ?? null,
    broadcast: entity.broadcast,
    megagroup: entity.megagroup,
    gigagroup: entity.gigagroup,
    verified: entity.verified,
    scam: entity.scam,
    fake: entity.fake,
    participantsCount: entity.participantsCount,
    date: toIsoDate(entity.date),
  });
}

export function normalizeDialog(dialog) {
  return compactObject({
    id: toStringId(dialog.id),
    name: dialog.name ?? null,
    title: dialog.title ?? null,
    isUser: dialog.isUser,
    isGroup: dialog.isGroup,
    isChannel: dialog.isChannel,
    pinned: dialog.pinned,
    archived: dialog.archived,
    folderId: dialog.folderId,
    unreadCount: dialog.unreadCount,
    unreadMentionsCount: dialog.unreadMentionsCount,
    entity: normalizeEntity(dialog.entity),
    message: dialog.message ? normalizeMessage(dialog.message) : null,
  });
}

export function normalizeMessage(message) {
  if (!message) {
    return null;
  }

  return compactObject({
    id: message.id,
    date: toIsoDate(message.date),
    timestamp: typeof message.date === "number" ? message.date : undefined,
    text: message.message ?? message.text ?? "",
    out: message.out,
    mentioned: message.mentioned,
    silent: message.silent,
    post: message.post,
    pinned: message.pinned,
    noforwards: message.noforwards,
    senderId: toStringId(message.senderId),
    chatId: toStringId(message.chatId),
    peerId: normalizePeer(message.peerId),
    fromId: normalizePeer(message.fromId),
    replyToMsgId: message.replyToMsgId,
    groupedId: toStringId(message.groupedId),
    views: message.views,
    forwards: message.forwards,
    editDate: toIsoDate(message.editDate),
    media: normalizeMedia(message.media),
    hasMedia: Boolean(message.media),
    action: message.action ? { className: message.action.className } : undefined,
  });
}

export function normalizePeer(peer) {
  if (!peer) {
    return null;
  }

  return compactObject({
    className: peer.className,
    userId: toStringId(peer.userId),
    chatId: toStringId(peer.chatId),
    channelId: toStringId(peer.channelId),
  });
}

export function normalizeMedia(media) {
  if (!media) {
    return null;
  }

  return compactObject({
    className: media.className,
    photoId: toStringId(media.photo?.id),
    documentId: toStringId(media.document?.id),
    mimeType: media.document?.mimeType,
    ttlSeconds: media.ttlSeconds,
  });
}

export function toStringId(value) {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (typeof value === "object" && typeof value.toString === "function") {
    return value.toString();
  }

  return String(value);
}

function displayName(user) {
  return [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username;
}

function toIsoDate(value) {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "number") {
    return new Date(value * 1000).toISOString();
  }

  return undefined;
}

function compactObject(value) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined),
  );
}
