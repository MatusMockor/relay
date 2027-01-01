import type { ReactNode } from 'react';
import { ListEdge } from './ListEdge';
import { END_THRESHOLD, type FeedView } from './use-feed-virtualizer';
import type { OlderMessages } from './use-older-messages';

export interface FeedFrameProps {
  readonly label: string;
  readonly feed: FeedView;
  readonly older: OlderMessages;
  readonly onNewest?: (() => void) | undefined;
  readonly renderRow: (index: number) => ReactNode;
}

export function FeedFrame({ label, feed, older, onNewest, renderRow }: FeedFrameProps) {
  const { scrollRef, virtualizer, items } = feed;
  return (
    <div className="cm-wrap">
      <ListEdge older={older} />
      <div className="cm-list" ref={scrollRef}>
        <div
          className="cm-items"
          role="feed"
          aria-label={label}
          aria-busy={older.loading}
          style={{ height: virtualizer.getTotalSize() }}
        >
          {items.map((item) => {
            const row = renderRow(item.index);
            return row === null ? null : (
              <div
                key={item.key}
                ref={virtualizer.measureElement}
                data-index={item.index}
                className="cm-slot"
                style={{ top: item.start }}
              >
                {row}
              </div>
            );
          })}
        </div>
      </div>
      {virtualizer.isAtEnd(END_THRESHOLD) && onNewest === undefined ? null : (
        <button
          type="button"
          className="btn cm-jump"
          onClick={
            onNewest ??
            (() => {
              virtualizer.scrollToEnd();
            })
          }
        >
          Na najnovšie
        </button>
      )}
    </div>
  );
}
