import { cx } from '@relay/ui';
import type { CustomEmoji } from './custom-emoji';
import type { EmojiCompletion } from './emoji-completion';
import { type EmojiOption, pickedName } from './emoji-options';
import { EmojiGlyph } from './EmojiGlyph';
import type { SkinTone } from './skin-tone';
import './emoji.css';

export interface EmojiCompletionListProps {
  readonly id: string;
  readonly completion: EmojiCompletion;
  readonly active: number;
  readonly tone: SkinTone | null;
  readonly customEmoji: readonly CustomEmoji[];
  readonly onActive: (index: number) => void;
  readonly onPick: (option: EmojiOption) => void;
}

export const completionOptionId = (listId: string, index: number): string => `${listId}-${index}`;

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
    <div id={id} className="ecl" role="listbox" aria-label="Návrhy emoji">
      {completion.options.map((option, index) => (
        <button
          key={option.name}
          id={completionOptionId(id, index)}
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={index === active}
          className={cx('ecl-item', index === active && 'on')}
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          onMouseMove={() => {
            onActive(index);
          }}
          onClick={() => {
            onPick(option);
          }}
        >
          <EmojiGlyph name={pickedName(option, tone)} customEmoji={customEmoji} />
          <span>{`:${option.name}:`}</span>
        </button>
      ))}
    </div>
  );
}
