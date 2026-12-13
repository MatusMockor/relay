import type { MailClient } from '@relay/client';
import { createDemoMailClient, demoIds } from '@relay/client/demo';
import type { MailAccount, ThreadDetail } from '@relay/shared';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Alert, type AlertButton, Pressable } from 'react-native';
import { useComposerSessions } from '../../src/features/compose/composer-sessions';
import { useComposer } from '../../src/features/compose/use-composer';
import { rootNavigation } from '../../src/navigation/root-navigation';
import { NEWSLETTER_SUBJECT } from './demo-threads';
import { findRowFor } from './inbox-driver';
import { renderApp } from './render-app';

export const DISCARD_QUESTION = 'Zahodiť rozpísaný mail?';

export const fullName = ({ displayName, email }: MailAccount): string =>
  `${displayName} (${email})`;

export const senderButton = (account: MailAccount) =>
  screen.getByRole('button', { name: `Od: ${fullName(account)}` });

export const accountOf = (accounts: readonly MailAccount[], key: string): MailAccount | undefined =>
  accounts.find(({ id }) => id === demoIds.account(key));

export interface ReplySource {
  readonly detail: ThreadDetail;
  readonly accounts: readonly MailAccount[];
}

export const replyOf = async (client: MailClient, key: string): Promise<ReplySource | null> => {
  const { items } = await client.listThreads({ view: 'inbox', limit: 200 });
  const thread = items.find(({ accountId }) => accountId === demoIds.account(key));
  expect(thread).toBeDefined();
  if (thread === undefined) {
    return null;
  }
  return { detail: await client.getThread(thread.id), accounts: await client.listAccounts() };
};

export const settleModal = async (): Promise<void> => {
  await act(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      }),
  );
};

export const navigateInAct = async (navigate: () => void): Promise<void> => {
  await act(navigate);
  await settleModal();
};

export const openComposer = async (sessionId: string): Promise<void> => {
  await navigateInAct(() => {
    rootNavigation.navigate('Compose', { sessionId });
  });
};

export const openReplyComposer = async (
  detail: ThreadDetail,
  accounts: readonly MailAccount[],
): Promise<string> => {
  const sessionId = useComposerSessions.getState().openReply(detail, accounts, 'mail');
  await openComposer(sessionId);
  await screen.findByRole('header', { name: 'Odpoveď' });
  return sessionId;
};

export const startNewMail = async (): Promise<void> => {
  await fireEvent.press(await screen.findByRole('button', { name: 'Nový mail' }));
  await screen.findByRole('header', { name: 'Nový mail' });
};

export const typeInto = async (label: string, text: string): Promise<void> => {
  await fireEvent.changeText(screen.getByLabelText(label), text);
};

export const spyOnAlert = () => jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

export const pressAlertButton = async (
  alert: ReturnType<typeof spyOnAlert>,
  text: string,
): Promise<void> => {
  const buttons: readonly AlertButton[] = alert.mock.calls.at(-1)?.[2] ?? [];
  const button = buttons.find((candidate) => candidate.text === text);
  expect(button).toBeDefined();
  await act(() => {
    button?.onPress?.();
  });
};

export const currentRouteName = (): string | undefined => rootNavigation.getCurrentRoute()?.name;

export const stackRoutes = () => rootNavigation.getRootState()?.routes ?? [];

export const stackRouteNames = (): readonly string[] => stackRoutes().map(({ name }) => name);

export const renderInbox = async () => {
  const client = createDemoMailClient();
  await renderApp(client);
  await findRowFor(NEWSLETTER_SUBJECT);
  return { client, accounts: await client.listAccounts() };
};

export interface SubmitProbeProps {
  readonly sessionId: string;
  readonly onSubmit: (sessionId: string) => void;
}

export function SubmitProbe({ sessionId, onSubmit }: SubmitProbeProps) {
  const composer = useComposer(sessionId, onSubmit, () => undefined);
  if (composer?.sender == null) {
    return null;
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Odoslať" onPress={composer.submit} />
  );
}
