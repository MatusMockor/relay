import { DeferredQueue } from '@relay/client';
import { AppState, type AppStateStatus } from 'react-native';
import { JournalDraftSaver, systemTimers } from '../../src/features/compose/journal-draft-saver';
import type { SendJournal } from '../../src/features/compose/send-journal';
import { SendBackground } from '../../src/platform/send-background';
import { sendAwarePower } from '../../src/platform/send-power';
import { journalOn } from './journal-entries';
import type { NodeJournalFolder } from './node-journal-folder';
import { RecordingBackgroundTime } from './recording-background-time';

export interface PowerHarness {
  readonly events: string[];
  readonly time: RecordingBackgroundTime;
  readonly queue: DeferredQueue;
  readonly background: SendBackground;
  readonly drafts: JournalDraftSaver;
  readonly journal: SendJournal;
  readonly stop: () => void;
}

export const powerHarness = (folder: NodeJournalFolder, fallbackMs = 5_000): PowerHarness => {
  Reflect.set(AppState, 'currentState', 'unknown');
  const events: string[] = [];
  const time = new RecordingBackgroundTime(events);
  const queue = new DeferredQueue();
  const background = new SendBackground(queue, time);
  const journal = journalOn(folder);
  const drafts = new JournalDraftSaver(journal, systemTimers);
  const target = { postPower: (event: string) => events.push(event) };
  const stop = sendAwarePower(target, { background, drafts, fallbackMs }).start();
  return { events, time, queue, background, drafts, journal, stop };
};

export const queueSend = (
  harness: PowerHarness,
  delayMs: number,
  commit: () => Promise<void>,
): void => {
  harness.background.hold();
  harness.queue.enqueue(delayMs, async () => {
    try {
      await commit();
    } finally {
      harness.background.settled();
    }
  });
};

export const emitAppState = async (state: AppStateStatus): Promise<void> => {
  const listener = jest.mocked(AppState).addEventListener.mock.calls.at(-1)?.[1];
  expect(listener).toBeDefined();
  listener?.(state);
  await Promise.resolve();
};

export interface Gate {
  readonly wait: () => Promise<void>;
  readonly open: () => void;
}

export const gate = (): Gate => {
  let open = (): void => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait: () => opened, open };
};
