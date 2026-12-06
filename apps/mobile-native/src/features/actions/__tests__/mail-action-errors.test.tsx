import { type MailClient, MailClientError } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import type { ThreadSummary } from '@relay/shared';
import { fireEvent, screen } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { renderWithClient, testServices } from '../../../../test/support/render-app';
import { ToastHost } from '../../../ui/ToastHost';
import { appToasts } from '../../../ui/toasts';
import { useAppMailActions } from '../use-app-mail-actions';

const RAW = 'IMAP STORE failed: NO [ALERT] Mailbox is read-only';

function DoneHarness({ thread }: { readonly thread: ThreadSummary }) {
  const actions = useAppMailActions();
  return (
    <>
      <Pressable
        testID="act-done"
        onPress={() => {
          actions.done(thread);
        }}
      >
        <Text>done</Text>
      </Pressable>
      <ToastHost store={appToasts} />
    </>
  );
}

const refusingClient = (base: MailClient): MailClient => ({
  ...base,
  applyThreadAction: () =>
    Promise.reject(new MailClientError({ code: 'provider_error', message: RAW })),
});

describe('mail action failures', () => {
  it('shows neutral Slovak copy for a provider failure and keeps the raw error in the log', async () => {
    const base = createDemoMailClient();
    const [thread] = (await base.listThreads({ view: 'inbox', limit: 200 })).items;
    expect(thread).toBeDefined();
    if (thread === undefined) {
      return;
    }
    const client = refusingClient(base);
    const logged: string[] = [];
    await renderWithClient(
      client,
      <DoneHarness thread={thread} />,
      testServices(client, { log: (line) => logged.push(line) }),
    );

    await fireEvent.press(screen.getByTestId('act-done'));

    expect(await screen.findByText('Komunikácia s poštovým serverom zlyhala.')).toBeTruthy();
    expect(screen.queryByText(new RegExp(RAW.slice(0, 10)))).toBeNull();
    expect(logged.some((line) => line.includes(RAW))).toBe(true);
  });
});
