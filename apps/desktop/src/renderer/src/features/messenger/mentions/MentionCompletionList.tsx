import { CompletionListbox } from '../../emoji/CompletionListbox';
import { ConversationName } from '../../sources/ConversationName';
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

function MentionLabel({ option }: { readonly option: MentionOption }) {
  const { reference, name, label, kind } = option;
  if (kind !== null) {
    return <ConversationName conversation={{ kind, name }} />;
  }
  return reference.type === 'member' ? name : label;
}

function MentionRow({ option }: { readonly option: MentionOption }) {
  const { reference, name, avatarUrl, warning } = option;
  return (
    <>
      {reference.type === 'member' ? (
        <MemberAvatar name={name} seed={reference.memberId} url={avatarUrl} />
      ) : null}
      <span className="cm-mention">
        <MentionLabel option={option} />
      </span>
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
