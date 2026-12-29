import { describe, expect, it, vi } from 'vitest';
import { type CloseEvent, WindowCloseGuard } from '../../src/main/window/window-close-guard';
import { ManualTime } from './support/manual-time';

class TestWindow {
  destroyed = false;
  private listener: ((event: CloseEvent) => void) | null = null;

  constructor(private readonly events: string[]) {}

  isDestroyed(): boolean {
    return this.destroyed;
  }

  on(_event: 'close', listener: (event: CloseEvent) => void): this {
    this.listener = listener;
    return this;
  }

  close(): void {
    const preventDefault = vi.fn();
    this.listener?.({ preventDefault });
    const prevented = preventDefault.mock.calls.length > 0;
    this.destroyed = !prevented;
    this.events.push(prevented ? 'held' : 'closed');
  }
}

const setup = (listening = true) => {
  const time = new ManualTime();
  const events: string[] = [];
  const requests: number[] = [];
  const window = new TestWindow(events);
  const guard = new WindowCloseGuard({
    timers: time,
    deadlineMs: 5_000,
    quit: () => {
      events.push('quit');
      window.close();
    },
    onTimeout: () => events.push('timeout'),
  });
  if (listening) {
    guard.requests.subscribe(({ request }) => requests.push(request));
  }
  guard.watch(window);
  return { time, events, requests, window, guard };
};

describe('WindowCloseGuard', () => {
  it('holds the window until the unsaved work is confirmed', async () => {
    const { time, events, requests, window, guard } = setup();

    window.close();
    window.close();
    await time.advance(4_000);
    expect(events).toEqual(['held', 'held']);
    expect(requests).toEqual([1]);

    guard.saved(99);
    await time.advance(0);
    expect(events).toEqual(['held', 'held']);

    guard.saved(1);
    await time.advance(0);
    expect(events).toEqual(['held', 'held', 'closed']);
    expect(time.pendingCount).toBe(0);
  });

  it('finishes quitting the app after the work is saved', async () => {
    const { time, events, window, guard } = setup();

    guard.quitRequested();
    window.close();
    guard.saved(1);
    await time.advance(0);

    expect(events).toEqual(['held', 'quit', 'closed']);
  });

  it('closes after the deadline when nothing is confirmed', async () => {
    const { time, events, window } = setup();

    window.close();
    await time.advance(4_999);
    expect(events).toEqual(['held']);
    await time.advance(1);

    expect(events).toEqual(['held', 'timeout', 'closed']);
  });

  it('closes at once when no page is listening', () => {
    const { events, window } = setup(false);

    window.close();

    expect(events).toEqual(['closed']);
  });
});
