import type { CorePowerEvent } from '@relay/mobile-core';
import { waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { AppStatePower } from '../app-state-power';
import { SUSPEND_FALLBACK_MS } from '../send-power';
import { emitAppState, gate, powerHarness, queueSend } from '../../../test/support/power-harness';
import { basisOf, newEntry, sampleDraft } from '../../../test/support/journal-entries';
import {
  tempJournalFolder,
  type TempJournalFolder,
} from '../../../test/support/node-journal-folder';

describe('AppStatePower', () => {
  const original: unknown = Reflect.get(AppState, 'currentState');
  let temp: TempJournalFolder;

  beforeEach(() => {
    temp = tempJournalFolder();
  });

  afterEach(() => {
    jest.useRealTimers();
    Reflect.set(AppState, 'currentState', original);
    temp.cleanup();
  });

  it('forwards the app state captured at start', () => {
    Reflect.set(AppState, 'currentState', 'background');
    const posted: CorePowerEvent[] = [];

    const stop = new AppStatePower({ postPower: (event) => posted.push(event) }).start();

    expect(posted).toEqual(['suspend']);
    stop();
  });

  it('does not forward an unknown initial state', () => {
    Reflect.set(AppState, 'currentState', 'unknown');
    const posted: CorePowerEvent[] = [];

    const stop = new AppStatePower({ postPower: (event) => posted.push(event) }).start();

    expect(posted).toEqual([]);
    stop();
  });

  it('holds one background task from the first queued send until the queue settles', async () => {
    const h = powerHarness(temp.folder);

    queueSend(h, 0, () => Promise.resolve());
    queueSend(h, 0, () => Promise.resolve());
    await h.queue.flushAll();

    expect(h.events).toEqual(['begin', 'end']);
    h.stop();
  });

  it('flushes pending sends before suspending', async () => {
    const h = powerHarness(temp.folder);
    const { journal } = h;
    await journal.write(newEntry('reopened'));
    await journal.reopen('reopened', basisOf(['pending']));
    journal.subscribe(() => h.events.push('journal write'));
    h.drafts.save(
      'reopened',
      { draft: sampleDraft(), recipientText: '', subject: 'Ponuka' },
      basisOf(['pending']),
    );
    queueSend(h, 60_000, () => {
      h.events.push('commit');
      return Promise.resolve();
    });

    await emitAppState('background');

    await waitFor(() => {
      expect(h.events).toEqual(['begin', 'journal write', 'commit', 'suspend', 'end']);
    });
    h.stop();
  });

  it('suspends when the background time expires and keeps the send journaled', async () => {
    const h = powerHarness(temp.folder);
    const { journal } = h;
    await journal.write(newEntry('send-1'));
    const hang = gate();
    queueSend(h, 60_000, async () => {
      await journal.transition('send-1', 'sending');
      h.events.push('sending');
      await hang.wait();
    });

    await emitAppState('background');
    await waitFor(() => {
      expect(h.events).toContain('sending');
    });
    h.time.expire();

    await waitFor(() => {
      expect(h.events).toContain('suspend');
    });
    expect(h.time.count('end')).toBe(1);
    expect((await journal.read('send-1'))?.state).toBe('sending');
    hang.open();
    await h.queue.flushAll();
    expect(h.time.count('end')).toBe(1);
    h.stop();
  });

  it('suspends when the background time expires while a draft write is pending', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    const h = powerHarness(temp.folder);
    const { journal } = h;
    await journal.write(newEntry('reopened'));
    await journal.reopen('reopened', basisOf(['pending']));
    await journal.write(newEntry('queued'));
    queueSend(h, 50, async () => {
      h.events.push('commit');
      await journal.transition('queued', 'sending');
    });
    h.drafts.save(
      'reopened',
      { draft: sampleDraft(), recipientText: '', subject: 'Ponuka' },
      basisOf(['pending']),
    );
    const held = temp.folder.holdWrites();

    await emitAppState('background');
    await held.reached;
    h.time.expire();

    await waitFor(() => {
      expect(h.events).toContain('suspend');
    });
    held.release();
    await h.drafts.flush();
    await jest.advanceTimersByTimeAsync(SUSPEND_FALLBACK_MS);
    expect(h.events).not.toContain('commit');
    expect(h.time.count('end')).toBe(1);
    expect((await journal.read('queued'))?.state).toBe('pending');

    await emitAppState('active');
    await waitFor(() => {
      expect(h.events).toContain('commit');
    });
    h.stop();
  });

  it('suspends after the fallback when iOS refuses a task', async () => {
    const h = powerHarness(temp.folder, 100);
    h.time.refuse = true;
    const hang = gate();
    queueSend(h, 60_000, () => hang.wait());

    await emitAppState('background');

    await waitFor(() => {
      expect(h.events).toEqual(['refused', 'refused', 'suspend']);
    });
    hang.open();
    h.stop();
  });

  it('suspends at once and hands nothing off when the task expired while registering', async () => {
    const h = powerHarness(temp.folder, 60_000);
    h.time.expireOnBegin = true;
    queueSend(h, 50, () => {
      h.events.push('commit');
      return Promise.resolve();
    });

    await emitAppState('background');

    await waitFor(() => {
      expect(h.events).toEqual(['expired on begin', 'expired on begin', 'suspend']);
    });
    expect(h.background.mayHandOff()).toBe(false);
    h.time.expireOnBegin = false;
    await emitAppState('active');
    await waitFor(() => {
      expect(h.events).toContain('commit');
    });
    expect(h.background.mayHandOff()).toBe(true);
    h.stop();
  });

  it('posts a resume that arrives during the flush after the suspend', async () => {
    const h = powerHarness(temp.folder);
    const hang = gate();
    queueSend(h, 60_000, () => hang.wait());

    await emitAppState('background');
    await emitAppState('active');
    expect(h.events).toEqual(['begin']);
    hang.open();

    await waitFor(() => {
      expect(h.events).toEqual(['begin', 'suspend', 'end', 'resume']);
    });
    h.stop();
  });

  it('keeps the queue paused when the app leaves again before the first flush ends', async () => {
    jest.useFakeTimers();
    const h = powerHarness(temp.folder);
    const hang = gate();
    queueSend(h, 60_000, () => hang.wait());

    await emitAppState('background');
    await emitAppState('active');
    queueSend(h, 50, () => {
      h.events.push('late commit');
      return Promise.resolve();
    });
    await emitAppState('background');
    hang.open();
    await waitFor(() => {
      expect(h.events).toEqual(['begin', 'suspend', 'end', 'resume', 'suspend']);
    });
    await jest.advanceTimersByTimeAsync(1_000);
    expect(h.events).not.toContain('late commit');

    await emitAppState('active');
    await jest.advanceTimersByTimeAsync(50);
    expect(h.events.slice(5)).toEqual(['begin', 'resume', 'late commit', 'end']);
    h.stop();
  });

  it('does not start a second flush for a background during the flush', async () => {
    Reflect.set(AppState, 'currentState', 'unknown');
    const posted: CorePowerEvent[] = [];
    const hang = gate();
    let flushes = 0;
    const power = new AppStatePower(
      { postPower: (event) => posted.push(event) },
      {
        beforeSuspend: async () => {
          flushes += 1;
          await hang.wait();
        },
      },
    );
    const stop = power.start();

    await emitAppState('background');
    await emitAppState('active');
    await emitAppState('background');
    hang.open();

    await waitFor(() => {
      expect(posted).toEqual(['suspend', 'resume', 'suspend']);
    });
    expect(flushes).toBe(1);
    stop();
  });

  it('survives repeated background and foreground transitions', async () => {
    const h = powerHarness(temp.folder);

    for (let cycle = 0; cycle < 3; cycle += 1) {
      queueSend(h, 60_000, () => {
        h.events.push('commit');
        return Promise.resolve();
      });
      await emitAppState('background');
      await waitFor(() => {
        expect(h.events.at(-1)).toBe('end');
      });
      await emitAppState('active');
      await waitFor(() => {
        expect(h.events.at(-1)).toBe('resume');
      });
    }

    const cycle = ['begin', 'commit', 'suspend', 'end', 'resume'];
    expect(h.events).toEqual([...cycle, ...cycle, ...cycle]);
    h.stop();
  });
});
