import { Avatar } from '@relay/ui';
import { useState } from 'react';
import { providerImageUrl } from '../content/image-url';
import { useMessenger } from '../state/messenger-context';

export interface MemberAvatarProps {
  readonly name: string;
  readonly seed: string;
  readonly url: string | null;
}

export function MemberAvatar({ name, seed, url }: MemberAvatarProps) {
  const { connection } = useMessenger();
  const [failed, setFailed] = useState<string | null>(null);
  const source = url === null ? null : providerImageUrl(connection.provider, url);
  if (source === null || failed === source) {
    return <Avatar name={name} seed={seed} />;
  }
  return (
    <img
      className="cm-av"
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
