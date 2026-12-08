import { deliverMail } from '@relay/local-runtime/testing';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useGoogleAppWorld } from '../../../../test/support/google-app-world';
import { findRowFor } from '../../../../test/support/inbox-driver';

const GOOGLE = 'Prihlásiť sa cez Google';
const SUBJECT = 'Po novom prihlásení';
const SYNC_TIMEOUT = { timeout: 20_000, interval: 200 };
const ACCESS_TOKEN_MS = 3600 * 1000;

jest.setTimeout(60_000);

describe('account error banner for a Gmail account', () => {
  const world = useGoogleAppWorld();

  it('syncs the Gmail account again instead of offering a password fix', async () => {
    const { client } = await world.start();
    await fireEvent.press(await screen.findByRole('button', { name: GOOGLE }));
    await screen.findByText('Doručená pošta', {}, SYNC_TIMEOUT);
    const [account] = await client.listAccounts();
    const loginProblem = `Účet ${world.mailbox.email} sa nevie prihlásiť.`;

    await act(async () => {
      await world.mailbox.issueAccessToken();
      await client.syncNow(account?.id).catch(() => undefined);
    });

    expect(await screen.findByText(loginProblem, {}, SYNC_TIMEOUT)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Opraviť heslo' })).toBeNull();
    await act(() => world.time.advance(ACCESS_TOKEN_MS));

    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));

    await waitFor(async () => {
      expect(await client.listAccounts()).toMatchObject([{ status: 'connected', lastError: null }]);
    }, SYNC_TIMEOUT);
    expect(screen.queryByText(loginProblem)).toBeNull();
    await deliverMail(world.mailbox.account, {
      from: world.mailbox.email,
      subject: SUBJECT,
      text: 'Ahoj',
    });
    await act(() => client.syncNow(account?.id));
    expect(await findRowFor(SUBJECT, SYNC_TIMEOUT)).toBeTruthy();
  });
});
