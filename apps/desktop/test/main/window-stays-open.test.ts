import { afterEach, describe, expect, it } from 'vitest';
import { createClosingWindows, DEADLINE_MS, settleStreams } from './support/closing-windows';

describe('a window whose page refuses to close', () => {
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
