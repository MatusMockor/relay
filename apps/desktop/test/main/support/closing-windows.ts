import { vi } from 'vitest';
import { composeIpc } from '../../../src/main/composition/compose-ipc';
import { type CloseEvent, WindowCloseGuard } from '../../../src/main/window/window-close-guard';
import { createRelayBridge } from '../../../src/preload/create-bridge';
import { InMemoryIpc } from '../in-memory-ipc';
import { ManualTime } from './manual-time';

export const DEADLINE_MS = 5_000;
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

export const settleStreams = () =>
  vi.waitFor(() => new Promise((resolve) => setTimeout(resolve, 5)));

export const createClosingWindows = () => {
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
