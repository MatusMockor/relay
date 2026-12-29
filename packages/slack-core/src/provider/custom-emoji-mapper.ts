import type { RemoteChatEmoji } from '@relay/engine';
import { ChatCustomEmojiSchema } from '@relay/shared/domain';

const RemoteEmojiSchema = ChatCustomEmojiSchema.pick({ name: true, url: true });

export const toCustomEmoji = (emoji: Readonly<Record<string, string>>): RemoteChatEmoji[] =>
  Object.entries(emoji).flatMap(([name, url]) => {
    const parsed = RemoteEmojiSchema.safeParse({ name, url });
    return parsed.success ? [parsed.data] : [];
  });
