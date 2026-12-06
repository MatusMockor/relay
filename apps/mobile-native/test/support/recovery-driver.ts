import { type DraftContent, messageIdHeaderFor } from '@relay/shared';
import { act, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { randomFillSync } from 'node:crypto';
import { resetComposerSessions } from '../../src/features/compose/composer-sessions';
import { VersionedJournalFiles } from '../../src/features/compose/journal-files';
import type { NewJournaledSend } from '../../src/features/compose/journaled-send';
import { SendJournal } from '../../src/features/compose/send-journal';
import { appToasts } from '../../src/ui/toasts';
import { newEntry } from './journal-entries';
import { releaseRenderedApps, renderApp } from './render-app';
import { type AppProcess, newAppProcess, type SendWorld } from './send-world';

export const SUBJECT = 'Nova ponuka';
export const BODY = 'Dobry den, posielam novu ponuku.';
export const MAYBE_SENT =
  'Tento mail mohol už odísť. Ak ho odošleš znova, príjemca ho môže dostať dvakrát.';

export const newMessageId = (world: SendWorld): string =>
  messageIdHeaderFor(world.sender.email, (bytes) => {
    randomFillSync(bytes);
  });

export const draftFor = (world: SendWorld, changes: Partial<DraftContent> = {}): DraftContent => ({
  accountId: world.account.id,
  to: [{ name: null, email: world.recipient.email }],
  cc: [],
  bcc: [],
  subject: SUBJECT,
  body: BODY,
  inReplyToThreadId: null,
  inReplyToMessageId: null,
  attachments: [],
  ...changes,
});

export const earlierJournal = (world: SendWorld, now = () => new Date()): SendJournal =>
  new SendJournal(new VersionedJournalFiles(world.folder), 'earlier-process', now);

export const seedEntry = async (
  world: SendWorld,
  changes: Partial<NewJournaledSend> = {},
  now?: () => Date,
): Promise<NewJournaledSend> => {
  const entry = newEntry(`seed-${newMessageId(world).slice(1, 9)}`, {
    draft: draftFor(world),
    subject: SUBJECT,
    messageIdHeader: newMessageId(world),
    ...changes,
  });
  await earlierJournal(world, now).write(entry);
  return entry;
};

export const launchApp = async (
  world: SendWorld,
  now?: () => Date,
  lookupTimeoutMs?: number,
): Promise<AppProcess> => {
  const launched = newAppProcess(world.core, world.folder, world.logs, { now, lookupTimeoutMs });
  await renderApp(launched.client, launched.services);
  return launched;
};

export const relaunch = async (
  world: SendWorld,
  killed: AppProcess,
  now?: () => Date,
): Promise<AppProcess> => {
  killed.services.sendQueue.pause();
  await releaseRenderedApps();
  resetComposerSessions();
  appToasts.reset();
  return launchApp(world, now);
};

export const resumeApp = async (): Promise<void> => {
  const listen = jest.mocked(AppState).addEventListener.mock;
  const live = listen.calls.filter((_call, index) => {
    const remove: unknown = Reflect.get(Object(listen.results[index]?.value), 'remove');
    return jest.isMockFunction(remove) && remove.mock.calls.length === 0;
  });
  await act(async () => {
    live.forEach(([type, listener]) => {
      if (type !== 'change') {
        return;
      }
      listener('active');
    });
    await Promise.resolve();
  });
};

export const rowButton = (title: string, label: string, subject = SUBJECT) =>
  screen.findByRole('button', { name: `${title}, ${subject}, ${label}` });

export const maybeSentRow = (subject = SUBJECT) =>
  rowButton('Mail možno neodišiel', 'Otvoriť', subject);

export const noRecoveryRows = (): void => {
  expect(screen.queryByText('Neodoslaný mail')).toBeNull();
  expect(screen.queryByText('Mail možno neodišiel')).toBeNull();
  expect(screen.queryByText('Stav mailu sa nedá overiť')).toBeNull();
};
