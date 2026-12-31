import { Icon } from '@relay/ui';

export function SourceNote({ text, open }: { readonly text: string; readonly open: boolean }) {
  return (
    <span className="src-note-s">
      <span>{text}</span>
      <Icon name={open ? 'down' : 'forward'} size={13} />
    </span>
  );
}
