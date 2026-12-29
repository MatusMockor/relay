import { afterEach, describe, expect, it } from 'vitest';
import { createClosingWindows, DEADLINE_MS, settleStreams } from './support/closing-windows';

describe('WindowCloseGuard', () => {
  const running: (() => void)[] = [];
  const start = () => {
    const desktop = createClosingWindows();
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
});
