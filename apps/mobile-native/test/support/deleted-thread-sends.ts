import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';
import { REPLY, type TrashedWorld } from './deleted-thread-world';
import { rowButton } from './recovery-driver';
import { journalEntries, pressSend, queuedEntry, waitForMails } from './send-driver';
import { type AppProcess, SYNC_TIMEOUT } from './send-world';

const SentDraftSchema = z.object({
  draft: z.object({ inReplyToMessageId: z.string().nullable(), body: z.string() }),
});

export const sentDrafts = ({ world }: TrashedWorld) =>
  world.tap.calls('local.send').map((input) => SentDraftSchema.parse(input).draft);

export const withoutParent = (input: unknown): boolean =>
  SentDraftSchema.parse(input).draft.inReplyToMessageId === null;

export const sendUnsentReply = async (app: AppProcess): Promise<string> => {
  await fireEvent.press(await rowButton('Neodoslaný mail', 'Otvoriť', REPLY));
  await screen.findByRole('button', { name: 'Odoslať' });
  await pressSend();
  return (await queuedEntry(app.services))?.id ?? '';
};

export const expectDelivered = async ({ world }: TrashedWorld, app: AppProcess): Promise<void> => {
  const [mail] = await waitForMails(world.recipient, 1);
  expect(mail?.subject).toBe(REPLY);
  await waitFor(async () => {
    expect(await journalEntries(app.services)).toEqual([]);
  }, SYNC_TIMEOUT);
};
