import { cx, moveRovingFocus, rovingTabIndex } from '@relay/ui';
import { EmojiGlyph } from './EmojiGlyph';
import type { SkinTone } from './skin-tone';

const TONE_CHOICES: readonly { readonly tone: SkinTone | null; readonly label: string }[] = [
  { tone: null, label: 'Bez odtieňa' },
  { tone: 2, label: 'Svetlý' },
  { tone: 3, label: 'Stredne svetlý' },
  { tone: 4, label: 'Stredný' },
  { tone: 5, label: 'Stredne tmavý' },
  { tone: 6, label: 'Tmavý' },
];

export interface SkinToneChoiceProps {
  readonly value: SkinTone | null;
  readonly onChange: (tone: SkinTone | null) => void;
}

export function SkinToneChoice({ value, onChange }: SkinToneChoiceProps) {
  const current = TONE_CHOICES.findIndex((choice) => choice.tone === value);
  return (
    <div
      className="epk-tones"
      role="radiogroup"
      aria-label="Odtieň pleti"
      onKeyDown={(event) => {
        const target = moveRovingFocus(event, {
          selector: 'button',
          current,
          count: TONE_CHOICES.length,
          vertical: true,
        });
        const choice = target === null ? undefined : TONE_CHOICES[target];
        if (choice !== undefined) {
          onChange(choice.tone);
        }
      }}
    >
      {TONE_CHOICES.map(({ tone, label }, index) => (
        <button
          key={label}
          type="button"
          role="radio"
          className={cx('epk-tone', tone === value && 'on')}
          aria-checked={tone === value}
          aria-label={label}
          title={label}
          tabIndex={rovingTabIndex(index, current)}
          onClick={() => {
            onChange(tone);
          }}
        >
          <EmojiGlyph name="hand" customEmoji={[]} skinTone={tone} />
        </button>
      ))}
    </div>
  );
}
