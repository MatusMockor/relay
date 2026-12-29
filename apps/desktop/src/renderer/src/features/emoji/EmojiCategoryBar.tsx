import { cx, moveRovingFocus, rovingTabIndex } from '@relay/ui';
import { EmojiGlyph } from './EmojiGlyph';
import { type EmojiSection, type EmojiSectionId, SECTION_LABELS } from './emoji-sections';

const SECTION_ICONS: Readonly<Record<EmojiSectionId, string>> = {
  recent: 'clock3',
  custom: 'sparkles',
  results: 'mag',
  smileys: 'grinning',
  people: 'wave',
  nature: 'bear',
  food: 'hamburger',
  travel: 'airplane',
  activities: 'soccer',
  objects: 'bulb',
  symbols: 'heart',
  flags: 'checkered_flag',
};

export interface EmojiCategoryBarProps {
  readonly sections: readonly EmojiSection[];
  readonly active: EmojiSectionId | null;
  readonly onSelect: (id: EmojiSectionId) => void;
}

export function EmojiCategoryBar({ sections, active, onSelect }: EmojiCategoryBarProps) {
  const current = sections.findIndex((section) => section.id === active);
  return (
    <div
      className="epk-cats"
      role="toolbar"
      aria-label="Kategórie emoji"
      onKeyDown={(event) => {
        const target = moveRovingFocus(event, {
          selector: 'button',
          current,
          count: sections.length,
          vertical: false,
        });
        const section = target === null ? undefined : sections[target];
        if (section !== undefined) {
          onSelect(section.id);
        }
      }}
    >
      {sections.map(({ id }, index) => (
        <button
          key={id}
          type="button"
          className={cx('epk-cat', id === active && 'on')}
          aria-label={SECTION_LABELS[id]}
          title={SECTION_LABELS[id]}
          aria-pressed={id === active}
          tabIndex={rovingTabIndex(index, current)}
          onClick={() => {
            onSelect(id);
          }}
        >
          <EmojiGlyph name={SECTION_ICONS[id]} customEmoji={[]} />
        </button>
      ))}
    </div>
  );
}
