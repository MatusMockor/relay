import { describeWhen, remindPresets } from '@relay/client';
import type { ThreadId } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { rootNavigation } from '../../src/navigation/root-navigation';
import type { SendWorld } from './send-world';
import { SYNC_TIMEOUT } from './send-world';

export const presetDate = (clock: Date): Date => {
  const preset = remindPresets(clock)[0];
  expect(preset).toBeDefined();
  return preset?.date ?? clock;
};

export const remindAtThreadPreset = async (clock: Date): Promise<void> => {
  const preset = remindPresets(clock)[0];
  expect(preset).toBeDefined();
  if (preset === undefined) {
    return;
  }
  await fireEvent.press(await screen.findByRole('button', { name: 'Pripomenúť' }));
  const { phrase } = describeWhen(preset.date, clock);
  await fireEvent.press(await screen.findByRole('button', { name: `${preset.label}, ${phrase}` }));
};

export const cancelThreadReminder = async (): Promise<void> => {
  const button = await screen.findByRole('button', { name: 'Vrátiť do Doručenej pošty' });
  await fireEvent.press(button);
};

export const expectRemindedAt = async (
  world: SendWorld,
  threadId: ThreadId,
  at: Date | null,
): Promise<void> => {
  await waitFor(async () => {
    const { thread } = await world.core.getThread(threadId);
    expect(thread.state === 'reminder' ? thread.remindAt : null).toBe(at?.toISOString() ?? null);
  }, SYNC_TIMEOUT);
};

export const openThread = async (threadId: ThreadId, subject: string): Promise<void> => {
  await waitFor(() => {
    expect(rootNavigation.isReady()).toBe(true);
  });
  await act(() => {
    rootNavigation.navigate('Thread', { threadId });
  });
  await screen.findByRole('header', { name: subject }, SYNC_TIMEOUT);
};
