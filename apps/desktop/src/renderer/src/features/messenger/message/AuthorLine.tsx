import { messageTimeLabel } from '@relay/client';
import type { ReactNode } from 'react';

export interface AuthorLineProps {
  readonly name: string;
  readonly isOwn: boolean;
  readonly at: string | null;
  readonly time: string;
  readonly now: Date;
  readonly children?: ReactNode;
}

export function AuthorLine({ name, isOwn, at, time, now, children }: AuthorLineProps) {
  return (
    <header className="cm-h">
      <b title={isOwn ? name : undefined}>{isOwn ? 'Ty' : name}</b>
      {at === null ? null : (
        <time dateTime={at} title={messageTimeLabel(at, now)}>
          {time}
        </time>
      )}
      {children}
    </header>
  );
}
