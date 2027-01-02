import type { RefObject } from 'react';
import { END_THRESHOLD, type FeedView } from '../../messenger/list/use-feed-virtualizer';
import type { ReadingPlace } from '../live/reading-place';

type Virtualizer = FeedView['virtualizer'];

export type FeedPlace = Pick<ReadingPlace, 'rowKey' | 'offset'>;

const STABLE_FRAMES = 3;
const MAX_FRAMES = 40;
export const LEAVING_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

export class FeedPlaces {
  private cancel: (() => void) | null = null;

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
    return { rowKey: String(item.key), offset: element.scrollTop - item.start };
  }

  isAtEnd(place: FeedPlace): boolean {
    const element = this.scroller.current;
    const top = this.topOf(place);
    if (element === null || top === null) {
      return true;
    }
    return this.virtualizer().getTotalSize() - top - element.clientHeight <= END_THRESHOLD;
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
  }

  private hold(place: FeedPlace): void {
    const element = this.scroller.current;
    const leave = () => {
      this.stop();
    };
    LEAVING_EVENTS.forEach((name) => element?.addEventListener(name, leave, { passive: true }));
    let frame = 0;
    let stable = 0;
    const settle = (left: number) => {
      stable = this.put(place) ? stable + 1 : 0;
      if (stable >= STABLE_FRAMES || left === 0) {
        this.stop();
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
    const reachable = Math.max(0, Math.min(top, element.scrollHeight - element.clientHeight));
    if (Math.abs(element.scrollTop - reachable) <= 1) {
      return true;
    }
    this.virtualizer().scrollToOffset(top);
    return false;
  }

  private topOf({ rowKey, offset }: FeedPlace): number | null {
    const { options, measurementsCache } = this.virtualizer();
    for (let index = 0; index < options.count; index += 1) {
      if (options.getItemKey(index) === rowKey) {
        const item = measurementsCache[index];
        return item === undefined ? null : item.start + offset;
      }
    }
    return null;
  }
}
