import type { ChatMessage, ChatProviderKind } from '@relay/shared';
import { Avatar } from '@relay/ui';
import { useState } from 'react';
import { providerImageUrl } from '../messenger/content/image-url';

export interface SenderAvatarProps {
  readonly message: ChatMessage;
  readonly provider: ChatProviderKind;
}

export function SenderAvatar({ message, provider }: SenderAvatarProps) {
  const { authorAvatarUrl, authorId, authorName } = message;
  const [failed, setFailed] = useState<string | null>(null);
  const source = authorAvatarUrl === null ? null : providerImageUrl(provider, authorAvatarUrl);
  if (source === null || failed === source) {
    return <Avatar name={authorName} seed={authorId ?? authorName} />;
  }
  return (
    <img
      className="nx-photo"
      src={source}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => {
        setFailed(source);
      }}
    />
  );
}
