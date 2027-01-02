import type { RefObject } from 'react';
import {
  END_THRESHOLD,
  type FeedView,
  PADDING_END,
} from '../../messenger/list/use-feed-virtualizer';
import type { ReadingPlace } from '../live/reading-place';

type Virtualizer = FeedView['virtualizer'];

export type FeedPlace = Omit<ReadingPlace, 'open'>;

const STABLE_FRAMES = 3;
const MAX_FRAMES = 40;
export const LEAVING_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

const missingOf = ({ scrollHeight, scrollTop, clientHeight }: HTMLElement): number =>
  scrollHeight - scrollTop - clientHeight;

export class FeedPlaces {
  private cancel: (() => void) | null = null;
  private held: FeedPlace | null = null;
  private settled: (() => void) | null = null;

  constructor(
    private readonly scroller: RefObject<HTMLElement | null>,
    private readonly virtualizer: () => Virtualizer,
  ) {}

  current(): FeedPlace | null {
    const element = this.scroller.current;
    const item =
      element === null ? undefined : this.virtualizer().getVirtualItemForOffset(element.scrollTop);
    if (element === null || item === undefined) {
      return null;
    }
    const height = element.clientHeight;
    return {
      rowKey: String(item.key),
      offset: element.scrollTop - item.start,
      atEnd: this.virtualizer().getTotalSize() - element.scrollTop - height <= END_THRESHOLD,
      height,
    };
  }

  seenEnd(): FeedPlace | null {
    const place = this.showsEnd() ? this.current() : null;
    if (place === null || this.below(place) > PADDING_END) {
      return null;
    }
    return this.isMeasuredFrom(place) ? place : null;
  }

  leadsToEnd(place: FeedPlace): boolean {
    return this.topOf(place) === null || (place.atEnd && this.below(place) <= END_THRESHOLD);
  }

  showsEnd(): boolean {
    const element = this.scroller.current;
    if (element === null) {
      return false;
    }
    if (this.held !== null) {
      const isEnd =
        this.leadsToEnd(this.held) || this.below(this.held, element.clientHeight) <= PADDING_END;
      return isEnd && this.isMeasuredFrom(this.held);
    }
    return missingOf(element) <= PADDING_END;
  }

  onSettled(listener: () => void): () => void {
    this.settled = listener;
    return () => {
      this.settled = null;
    };
  }

  isNear(place: FeedPlace): boolean {
    const element = this.scroller.current;
    const top = this.topOf(place);
    if (element === null || top === null) {
      return false;
    }
    const reachable = Math.min(top, element.scrollHeight - element.clientHeight);
    return Math.abs(element.scrollTop - reachable) < element.clientHeight / 2;
  }

  show(place: FeedPlace): void {
    if (this.topOf(place) === null) {
      this.showEnd();
      return;
    }
    this.stop();
    this.hold(place);
  }

  showEnd(): void {
    this.stop();
    this.virtualizer().scrollToEnd();
  }

  stop(): void {
    this.cancel?.();
    this.cancel = null;
    this.held = null;
  }

  private hold(place: FeedPlace): void {
    this.held = place;
    const element = this.scroller.current;
    const leave = () => {
      this.stop();
      this.settled?.();
    };
    LEAVING_EVENTS.forEach((name) => element?.addEventListener(name, leave, { passive: true }));
    let frame = 0;
    let stable = 0;
    const settle = (left: number) => {
      stable = this.put(place) ? stable + 1 : 0;
      if (stable >= STABLE_FRAMES || left === 0) {
        leave();
        return;
      }
      frame = window.requestAnimationFrame(() => {
        settle(left - 1);
      });
    };
    this.cancel = () => {
      window.cancelAnimationFrame(frame);
      LEAVING_EVENTS.forEach((name) => element?.removeEventListener(name, leave));
    };
    settle(MAX_FRAMES);
  }

  private put(place: FeedPlace): boolean {
    const element = this.scroller.current;
    const top = this.topOf(place);
    if (element === null || top === null) {
      return true;
    }
    if (this.leadsToEnd(place)) {
      return this.putEnd(element);
    }
    const reachable = Math.max(0, Math.min(top, element.scrollHeight - element.clientHeight));
    if (Math.abs(element.scrollTop - reachable) <= 1) {
      return true;
    }
    this.virtualizer().scrollToOffset(top);
    return false;
  }

  private putEnd(element: HTMLElement): boolean {
    if (missingOf(element) <= 1) {
      return true;
    }
    this.virtualizer().scrollToEnd();
    return false;
  }

  private below(place: FeedPlace, height = place.height): number {
    return this.virtualizer().getTotalSize() - (this.topOf(place) ?? 0) - height;
  }

  private isMeasuredFrom({ rowKey }: FeedPlace): boolean {
    const { measurementsCache, elementsCache } = this.virtualizer();
    return measurementsCache.slice(Math.max(0, this.indexOf(rowKey))).every(({ key, size }) => {
      const height = elementsCache.get(key)?.offsetHeight;
      return height !== undefined && Math.abs(height - size) <= 1;
    });
  }

  private topOf({ rowKey, offset }: FeedPlace): number | null {
    const item = this.virtualizer().measurementsCache[this.indexOf(rowKey)];
    return item === undefined ? null : item.start + offset;
  }

  private indexOf(rowKey: string): number {
    const { count, getItemKey } = this.virtualizer().options;
    for (let index = 0; index < count; index += 1) {
      if (getItemKey(index) === rowKey) {
        return index;
      }
    }
    return -1;
  }
}
