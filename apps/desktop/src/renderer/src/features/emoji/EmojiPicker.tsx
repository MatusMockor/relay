import { type AnchorRect, Popover } from '@relay/ui';
import { type KeyboardEvent, useId, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { CustomEmoji } from './custom-emoji';
import { emojiLayout } from './emoji-layout';
import { type EmojiOption, pickedName } from './emoji-options';
import { normalizeEmojiQuery } from './emoji-search';
import { browseSections, type EmojiSectionId, resultSections } from './emoji-sections';
import { EmojiCategoryBar } from './EmojiCategoryBar';
import { cellId, EmojiGrid } from './EmojiGrid';
import { readPreferredSkinTone, storePreferredSkinTone } from './preferred-skin-tone';
import { readRecentEmoji, rememberEmoji } from './recent-emoji';
import type { SkinTone } from './skin-tone';
import { SkinToneChoice } from './SkinToneChoice';
import { useEmojiGrid } from './use-emoji-grid';
import { cycleTabStops, usePickerFocus } from './use-picker-focus';
import './emoji.css';

export interface EmojiPickerProps {
  readonly anchor: AnchorRect;
  readonly customEmoji: readonly CustomEmoji[];
  readonly onPick: (name: string) => void;
  readonly onClose: () => void;
}

const PICKER_WIDTH = 340;

const isPlainKey = (event: KeyboardEvent): boolean =>
  !event.nativeEvent.isComposing && !event.metaKey && !event.ctrlKey && !event.altKey;

export function EmojiPicker({ anchor, customEmoji, onPick, onClose }: EmojiPickerProps) {
  const gridId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [recent] = useState(readRecentEmoji);
  const [tone, setTone] = useState(readPreferredSkinTone);
  const [query, setQuery] = useState('');
  const searching = normalizeEmojiQuery(query) !== '';
  const sections = useMemo(() => browseSections(customEmoji, recent), [customEmoji, recent]);
  const browse = useMemo(() => emojiLayout(sections), [sections]);
  const results = useMemo(
    () => emojiLayout(searching ? resultSections(customEmoji, query) : []),
    [customEmoji, query, searching],
  );
  const layout = searching ? results : browse;
  const grid = useEmojiGrid(layout);
  usePickerFocus(input);
  const active = layout.options[grid.cursor];
  const pick = (option: EmojiOption | undefined) => {
    if (option === undefined) {
      return;
    }
    const name = pickedName(option, tone);
    rememberEmoji(name);
    onClose();
    onPick(name);
  };
  const chooseTone = (next: SkinTone | null) => {
    storePreferredSkinTone(next);
    setTone(next);
  };
  const showSection = (section: EmojiSectionId) => {
    flushSync(() => {
      setQuery('');
    });
    grid.jumpTo(browse, section);
  };
  const onInputKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!isPlainKey(event)) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      pick(active);
      return;
    }
    if (event.shiftKey || !grid.move(event.key)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };
  return (
    <Popover
      anchor={anchor}
      label="Výber emoji"
      className="epk"
      width={PICKER_WIDTH}
      onClose={onClose}
    >
      <div onKeyDown={cycleTabStops}>
        <input
          ref={input}
          className="epk-input"
          type="text"
          role="combobox"
          aria-label="Hľadať emoji"
          aria-haspopup="grid"
          aria-expanded
          aria-controls={gridId}
          aria-activedescendant={grid.cursorVisible ? cellId(gridId, grid.cursor) : undefined}
          placeholder="Hľadať podľa názvu, napr. heart"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            grid.reset();
          }}
          onKeyDown={onInputKey}
        />
        <EmojiCategoryBar sections={sections} active={grid.section} onSelect={showSection} />
        <EmojiGrid
          id={gridId}
          layout={layout}
          items={grid.items}
          height={grid.height}
          scrollRef={grid.scrollRef}
          cursor={grid.cursor}
          tone={tone}
          customEmoji={customEmoji}
          onHover={grid.setCursor}
          onPick={pick}
        />
        <div className="epk-foot">
          <span className="epk-name" role="status">
            {active === undefined ? 'Nič sa nenašlo' : `:${active.name}:`}
          </span>
          <SkinToneChoice value={tone} onChange={chooseTone} />
        </div>
      </div>
    </Popover>
  );
}
