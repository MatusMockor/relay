import { cx } from '@relay/ui';
import type { VirtualItem } from '@tanstack/react-virtual';
import type { RefObject } from 'react';
import type { CustomEmoji } from './custom-emoji';
import { type CellsRow, EMOJI_COLUMNS, type EmojiLayout, VIEWPORT_HEIGHT } from './emoji-layout';
import { type EmojiOption, pickedName } from './emoji-options';
import { SECTION_LABELS } from './emoji-sections';
import { EmojiGlyph } from './EmojiGlyph';
import type { SkinTone } from './skin-tone';

export interface EmojiGridProps {
  readonly id: string;
  readonly layout: EmojiLayout;
  readonly items: readonly VirtualItem[];
  readonly height: number;
  readonly scrollRef: RefObject<HTMLDivElement | null>;
  readonly cursor: number;
  readonly tone: SkinTone | null;
  readonly customEmoji: readonly CustomEmoji[];
  readonly onHover: (index: number) => void;
  readonly onPick: (option: EmojiOption) => void;
}

export const cellId = (gridId: string, index: number): string => `${gridId}-${index}`;

export function EmojiGrid(props: EmojiGridProps) {
  const { id, layout, items, height, scrollRef, cursor, tone, customEmoji, onHover, onPick } =
    props;
  const cell = (row: CellsRow, option: EmojiOption, column: number) => {
    const index = row.first + column;
    const name = pickedName(option, tone);
    return (
      <button
        key={option.name}
        id={cellId(id, index)}
        type="button"
        role="gridcell"
        tabIndex={-1}
        aria-label={name}
        aria-colindex={column + 1}
        aria-selected={index === cursor}
        className={cx('epk-cell', index === cursor && 'on')}
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        onMouseMove={() => {
          onHover(index);
        }}
        onClick={() => {
          onPick(option);
        }}
      >
        <EmojiGlyph name={name} customEmoji={customEmoji} />
      </button>
    );
  };
  return (
    <div className="epk-scroll" ref={scrollRef} style={{ height: VIEWPORT_HEIGHT }}>
      <div
        id={id}
        className="epk-grid"
        role="grid"
        aria-label="Emoji"
        aria-rowcount={layout.rows.length}
        aria-colcount={EMOJI_COLUMNS}
        style={{ height }}
      >
        {items.map(({ index, key, start }) => {
          const row = layout.rows[index];
          if (row === undefined) {
            return null;
          }
          return (
            <div
              key={key}
              className="epk-row"
              role="row"
              aria-rowindex={index + 1}
              style={{ top: start }}
            >
              {row.kind === 'heading' ? (
                <span className="epk-head" role="rowheader" aria-colspan={EMOJI_COLUMNS}>
                  {SECTION_LABELS[row.section]}
                </span>
              ) : (
                row.options.map((option, column) => cell(row, option, column))
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
