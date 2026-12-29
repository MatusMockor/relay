import { afterEach, describe, expect, it, vi } from 'vitest';
import { composeIpc } from '../../src/main/composition/compose-ipc';
import { type CloseEvent, WindowCloseGuard } from '../../src/main/window/window-close-guard';
import { createRelayBridge } from '../../src/preload/create-bridge';
import { InMemoryIpc } from './in-memory-ipc';
import { ManualTime } from './support/manual-time';

const DEADLINE_MS = 5_000;
const appMetadata = {
  name: 'Relay',
  version: '0.1.40',
  isPackaged: true,
  platform: 'linux',
  electronVersion: '45.3.2',
};

class TestWindow {
  destroyed = false;
  private readonly closing: ((event: CloseEvent) => void)[] = [];
  private readonly closed: (() => void)[] = [];

  constructor(
    readonly webContents: { readonly id: number },
    private readonly log: (event: string) => void,
  ) {}

  isDestroyed(): boolean {
    return this.destroyed;
  }

  on(event: 'close' | 'closed', listener: (event: CloseEvent) => void): this {
    if (event === 'close') {
      this.closing.push(listener);
      return this;
    }
    this.closed.push(() => {
      listener({ preventDefault: () => undefined });
    });
    return this;
  }

  close(): void {
    const preventDefault = vi.fn();
    this.closing.forEach((listener) => {
      listener({ preventDefault });
    });
    if (preventDefault.mock.calls.length > 0) {
      this.log('held');
      return;
    }
    this.log('closed');
    this.destroy();
  }

  destroy(): void {
    this.destroyed = true;
    this.closed.forEach((listener) => {
      listener();
    });
  }
}

const settleStreams = () => vi.waitFor(() => new Promise((resolve) => setTimeout(resolve, 5)));

const setup = () => {
  const time = new ManualTime();
  const events: string[] = [];
  const windows: TestWindow[] = [];
  const stops: (() => void)[] = [];
  const guard = new WindowCloseGuard({
    timers: time,
    deadlineMs: DEADLINE_MS,
    quit: () => {
      events.push('quit');
      guard.quitRequested();
      windows
        .filter((window) => !window.destroyed)
        .forEach((window) => {
          window.close();
        });
    },
    onTimeout: () => events.push('timeout'),
  });
  const routers = composeIpc({ app: appMetadata, closeGuard: guard });
  const open = (name: string, listening = true) => {
    const id = windows.length + 1;
    const window = new TestWindow({ id }, (event) => events.push(`${name} ${event}`));
    windows.push(window);
    guard.watch(window);
    const asked: number[] = [];
    let stream = 0;
    const bridge = createRelayBridge(new InMemoryIpc(routers, String(id)), () => {
      stream += 1;
      return `${name}-${String(stream)}`;
    });
    if (listening) {
      stops.push(
        bridge.subscribe('app.window.closing', {
          onEvent: ({ request }) => asked.push(request),
          onError: () => undefined,
        }),
      );
    }
    const confirm = async (request: number | undefined) => {
      await bridge.invoke('app.window.saved', { request: request ?? 0 });
      await time.advance(0);
    };
    const refuse = async (request: number | undefined) => {
      await bridge.invoke('app.window.stay', { request: request ?? 0 });
      await time.advance(0);
    };
    return { window, asked, confirm, refuse };
  };
  const quit = () => {
    guard.quitRequested();
    windows.forEach((window) => {
      window.close();
    });
  };
  const stop = () => {
    stops.forEach((run) => {
      run();
    });
  };
  return { time, events, open, quit, stop };
};

describe('WindowCloseGuard', () => {
  const running: (() => void)[] = [];
  const start = () => {
    const desktop = setup();
    running.push(desktop.stop);
    return desktop;
  };
  afterEach(() => {
    running.splice(0).forEach((stop) => {
      stop();
    });
  });

  it('holds the window until the unsaved work is confirmed', async () => {
    const { time, events, open } = start();
    const a = open('A');
    await settleStreams();

    a.window.close();
    a.window.close();
    await settleStreams();
    await time.advance(4_000);
    expect(events).toEqual(['A held', 'A held']);
    expect(a.asked).toHaveLength(1);

    await a.confirm(99);
    expect(events).toEqual(['A held', 'A held']);

    await a.confirm(a.asked[0]);
    expect(events).toEqual(['A held', 'A held', 'A closed']);
    expect(time.pendingCount).toBe(0);
  });

  it('finishes quitting the app after the work is saved', async () => {
    const { events, open, quit } = start();
    const a = open('A');
    await settleStreams();

    quit();
    await settleStreams();
    await a.confirm(a.asked[0]);

    expect(events).toEqual(['A held', 'quit', 'A closed']);
  });

  it('closes after the deadline when nothing is confirmed', async () => {
    const { time, events, open } = start();
    const a = open('A');
    await settleStreams();

    a.window.close();
    await time.advance(DEADLINE_MS - 1);
    expect(events).toEqual(['A held']);
    await time.advance(1);

    expect(events).toEqual(['A held', 'timeout', 'A closed']);
  });

  it('closes at once when its page is not listening, although another page is', async () => {
    const { events, open } = start();
    const a = open('A', false);
    const b = open('B');
    await settleStreams();

    a.window.close();
    await settleStreams();

    expect(events).toEqual(['A closed']);
    expect(b.asked).toEqual([]);
  });

  it('asks only the closing window and ignores the answer of another one', async () => {
    const { events, open } = start();
    const a = open('A');
    const b = open('B');
    await settleStreams();

    a.window.close();
    await settleStreams();
    expect(a.asked).toHaveLength(1);
    expect(b.asked).toEqual([]);

    await b.confirm(a.asked[0]);
    expect(events).toEqual(['A held']);
    await a.confirm(a.asked[0]);
    expect(events).toEqual(['A held', 'A closed']);
  });

  it('lets each of two closing windows wait for its own answer', async () => {
    const { time, events, open } = start();
    const a = open('A');
    const b = open('B');
    await settleStreams();

    a.window.close();
    b.window.close();
    await settleStreams();
    await b.confirm(a.asked[0]);
    await a.confirm(b.asked[0]);
    expect(events).toEqual(['A held', 'B held']);

    await b.confirm(b.asked[0]);
    expect(events).toEqual(['A held', 'B held', 'B closed']);
    await time.advance(DEADLINE_MS);
    expect(events).toEqual(['A held', 'B held', 'B closed', 'timeout', 'A closed']);
  });

  it('quits only after the slower of two windows has saved', async () => {
    const { events, open, quit } = start();
    const a = open('A');
    const b = open('B');
    await settleStreams();

    quit();
    await settleStreams();
    await a.confirm(a.asked[0]);
    expect(events).toEqual(['A held', 'B held']);
    await b.confirm(b.asked[0]);

    expect(events).toEqual(['A held', 'B held', 'quit', 'A closed', 'B closed']);
  });

  it('quits after the deadline of the window that never answers', async () => {
    const { time, events, open, quit } = start();
    const a = open('A');
    open('B');
    await settleStreams();

    quit();
    await settleStreams();
    await a.confirm(a.asked[0]);
    await time.advance(DEADLINE_MS);

    expect(events).toEqual(['A held', 'B held', 'timeout', 'quit', 'A closed', 'B closed']);
  });

  it('is not blocked by a window that never listened or was destroyed while quitting', async () => {
    const { time, events, open, quit } = start();
    const a = open('A');
    open('B', false);
    const c = open('C');
    await settleStreams();

    quit();
    await settleStreams();
    await a.confirm(a.asked[0]);
    expect(events).toEqual(['A held', 'B closed', 'C held']);
    c.window.destroy();
    await time.advance(0);

    expect(events).toEqual(['A held', 'B closed', 'C held', 'quit', 'A closed']);
    expect(time.pendingCount).toBe(0);
  });

  it('stays open when its page refuses, and asks again at the next attempt', async () => {
    const { time, events, open } = start();
    const a = open('A');
    const b = open('B');
    await settleStreams();

    a.window.close();
    await settleStreams();
    await b.refuse(a.asked[0]);
    expect(time.pendingCount).toBe(1);
    await a.refuse(a.asked[0]);
    await time.advance(DEADLINE_MS);
    expect(events).toEqual(['A held']);

    a.window.close();
    await settleStreams();
    expect(a.asked).toHaveLength(2);
    await a.confirm(a.asked[1]);
    expect(events).toEqual(['A held', 'A held', 'A closed']);
  });

  it('does not quit when one window refuses, and still closes the saved ones', async () => {
    const { events, open, quit } = start();
    const a = open('A');
    const b = open('B');
    await settleStreams();

    quit();
    await settleStreams();
    await a.confirm(a.asked[0]);
    await b.refuse(b.asked[0]);
    expect(events).toEqual(['A held', 'B held', 'A closed']);

    quit();
    await settleStreams();
    await b.confirm(b.asked[1]);
    expect(events.slice(-3)).toEqual(['B held', 'quit', 'B closed']);
  });
});
