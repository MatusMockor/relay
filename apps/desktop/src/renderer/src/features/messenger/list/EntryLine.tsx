import { cx } from '@relay/ui';
import type { ConversationEntry } from '../entries/conversation-entries';

type LineEntry = Exclude<ConversationEntry, { readonly kind: 'message' }>;

export interface EntryLineProps {
  readonly entry: LineEntry;
  readonly startText: string;
}

export function EntryLine({ entry, startText }: EntryLineProps) {
  if (entry.kind === 'start') {
    return <p className="cm-start">{startText}</p>;
  }
  const label = entry.kind === 'unread' ? 'Nové správy' : entry.label;
  return (
    <div
      className={cx('cm-line', entry.kind === 'replies' && 'replies')}
      role="separator"
      aria-label={label}
    >
      <span>{label}</span>
    </div>
  );
}
