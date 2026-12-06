import type { MailClient } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import { type AttachmentMeta, AttachmentIdSchema, type ThreadId } from '@relay/shared';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { z } from 'zod';
import { VersionedJournalFiles } from '../../src/features/compose/journal-files';
import { SendJournal } from '../../src/features/compose/send-journal';
import { rootNavigation } from '../../src/navigation/root-navigation';
import { auditAccessibility } from './accessibility-audit';
import {
  demoClientWith,
  LONG_THREAD_SUBJECT,
  NEWSLETTER_SUBJECT,
  patchLastMessage,
  REMOTE_IMAGE_HTML,
} from './demo-threads';
import { newEntry } from './journal-entries';
import type { MemoryJournalFolder } from './memory-journal-folder';
import { addArchivedThread } from './server-search-driver';

export const expectNoProblems = (): void => {
  expect(auditAccessibility(screen.container)).toEqual([]);
};

const TabSchema = z.object({
  accessibilityLabel: z.string(),
  accessibilityRole: z.string(),
  accessibilityState: z.object({ selected: z.boolean() }),
});

const ActionsSchema = z.array(z.object({ name: z.string(), label: z.string() }));

export interface AuditedTab {
  readonly label: string;
  readonly role: string;
  readonly selected: boolean;
}

export const auditedTabs = (): AuditedTab[] =>
  screen.getAllByRole('tab').map(({ props }) => {
    const tab = TabSchema.parse(props);
    return {
      label: tab.accessibilityLabel,
      role: tab.accessibilityRole,
      selected: tab.accessibilityState.selected,
    };
  });

export const gestureActionsOf = (rows: readonly ReturnType<typeof screen.getByTestId>[]) =>
  rows.map(({ props }) => ActionsSchema.parse(props.accessibilityActions));

export const tabBarRoles = (): number[] =>
  screen.container
    .queryAll(({ props }) => props.accessibilityRole === 'tabbar')
    .map((bar) => within(bar).getAllByRole('tab').length);

export const pressButton = async (name: string): Promise<void> => {
  await fireEvent.press(await screen.findByRole('button', { name }));
};

export const UNKNOWN_SEND = { id: 'send-unknown', header: '<unknown@relay.test>' } as const;

export const seedJournal = async (folder: MemoryJournalFolder): Promise<void> => {
  const journal = new SendJournal(new VersionedJournalFiles(folder), 'earlier', () => new Date());
  await journal.write(newEntry('send-pending', { subject: 'Ponuka pre Janu' }));
  await journal.write(newEntry('send-maybe', { state: 'uncertain', subject: 'Faktúra' }));
  await journal.write(
    newEntry(UNKNOWN_SEND.id, {
      state: 'sending',
      subject: 'Zmluva',
      messageIdHeader: UNKNOWN_SEND.header,
    }),
  );
};

const LINKED_TEXT =
  'Ahoj, podklady sú na https://a.example/podklady.\n\n> Pôvodná správa\n> s citátom';

const PDF_ATTACHMENT: AttachmentMeta = {
  id: AttachmentIdSchema.parse('att_a11y_pdf'),
  filename: 'zmluva.pdf',
  contentType: 'application/pdf',
  size: 1_200_000,
  contentId: null,
  inline: false,
};

export const auditedClient = (failing = false): MailClient =>
  demoClientWith(
    (state) => {
      addArchivedThread(state, { id: 'thr_old_dph', account: 'efa', subject: 'DPH 07/2025' });
      patchLastMessage(state, NEWSLETTER_SUBJECT, {
        htmlBody: REMOTE_IMAGE_HTML,
        attachments: [PDF_ATTACHMENT],
      });
      patchLastMessage(state, LONG_THREAD_SUBJECT, { htmlBody: null, textBody: LINKED_TEXT });
    },
    { serverSearch: { delayMs: 10, fails: () => failing } },
  );

export const openThreadOf = async (client: MailClient, subject: string): Promise<ThreadId> => {
  const { items } = await client.listThreads({ view: 'inbox', limit: 200 });
  const thread = items.find((candidate) => candidate.subject === subject);
  expect(thread).toBeDefined();
  const threadId = thread?.id ?? demoIds.thread('missing');
  await act(() => {
    rootNavigation.navigate('Thread', { threadId });
  });
  await screen.findByRole('header', { name: subject });
  return threadId;
};
