import { CompletionListbox } from './CompletionListbox';
import type { CustomEmoji } from './custom-emoji';
import type { EmojiCompletion } from './emoji-completion';
import { type EmojiOption, pickedName } from './emoji-options';
import { EmojiGlyph } from './EmojiGlyph';
import type { SkinTone } from './skin-tone';

export interface EmojiCompletionListProps {
  readonly id: string;
  readonly completion: EmojiCompletion;
  readonly active: number;
  readonly tone: SkinTone | null;
  readonly customEmoji: readonly CustomEmoji[];
  readonly onActive: (index: number) => void;
  readonly onPick: (option: EmojiOption) => void;
}

export function EmojiCompletionList({
  id,
  completion,
  active,
  tone,
  customEmoji,
  onActive,
  onPick,
}: EmojiCompletionListProps) {
  return (
    <CompletionListbox
      id={id}
      label="Návrhy emoji"
      options={completion.options}
      active={active}
      keyOf={(option) => option.name}
      onActive={onActive}
      onPick={onPick}
      renderOption={(option) => (
        <>
          <EmojiGlyph name={pickedName(option, tone)} customEmoji={customEmoji} />
          <span>{`:${option.name}:`}</span>
        </>
      )}
    />
  );
}
