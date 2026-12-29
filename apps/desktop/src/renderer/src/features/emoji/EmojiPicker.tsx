import { type AnchorRect, Popover } from '@relay/ui';
import type { CustomEmoji } from './custom-emoji';
import { EmojiGlyph } from './EmojiGlyph';
import './emoji.css';

export interface EmojiPickerProps {
  readonly anchor: AnchorRect;
  readonly customEmoji: readonly CustomEmoji[];
  readonly onPick: (name: string) => void;
  readonly onClose: () => void;
}

const STARTERS = ['+1', 'heart', 'joy', 'tada', 'eyes', 'white_check_mark'];

export function EmojiPicker({ anchor, customEmoji, onPick, onClose }: EmojiPickerProps) {
  return (
    <Popover anchor={anchor} label="Výber emoji" className="epk" width={330} onClose={onClose}>
      {STARTERS.map((name) => (
        <button
          key={name}
          type="button"
          aria-label={name}
          onClick={() => {
            onClose();
            onPick(name);
          }}
        >
          <EmojiGlyph name={name} customEmoji={customEmoji} />
        </button>
      ))}
    </Popover>
  );
}
