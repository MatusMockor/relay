import { CompletionListbox } from '../../emoji/CompletionListbox';
import { MemberAvatar } from '../message/MemberAvatar';
import type { MentionCompletion } from './mention-completion';
import type { MentionOption } from './mention-options';

export interface MentionCompletionListProps {
  readonly id: string;
  readonly completion: MentionCompletion;
  readonly active: number;
  readonly onActive: (index: number) => void;
  readonly onPick: (option: MentionOption) => void;
}

function MentionRow({ option }: { readonly option: MentionOption }) {
  const { reference, name, label, avatarUrl, warning } = option;
  return (
    <>
      {reference.type === 'member' ? (
        <MemberAvatar name={name} seed={reference.memberId} url={avatarUrl} />
      ) : null}
      <span className="cm-mention">{reference.type === 'member' ? name : label}</span>
      {warning === null ? null : <span className="cm-mention-warn">{warning}</span>}
    </>
  );
}

export function MentionCompletionList({
  id,
  completion,
  active,
  onActive,
  onPick,
}: MentionCompletionListProps) {
  return (
    <CompletionListbox
      id={id}
      label="Návrhy zmienok"
      options={completion.options}
      active={active}
      keyOf={(option) => option.key}
      onActive={onActive}
      onPick={onPick}
      renderOption={(option) => <MentionRow option={option} />}
    />
  );
}
