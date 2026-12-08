import { act, fireEvent, screen } from '@testing-library/react-native';
import {
  fillAccount,
  fillServers,
  openAddAccount,
  type ServerEntry,
} from '../../../../test/support/account-form-driver';
import { useGoogleAppWorld } from '../../../../test/support/google-app-world';
import { startSilentMailServer } from '../../../../test/support/silent-mail-server';

const GOOGLE = 'Prihlásiť sa cez Google';
const SUBMIT = 'Pokračovať';
const VERIFYING = 'Overujem pripojenie...';
const TIMEOUT = { timeout: 20_000, interval: 100 };

jest.setTimeout(60_000);

describe('IMAP and Google registration in the account form', () => {
  const world = useGoogleAppWorld();

  it('keeps Google sign-in off while the IMAP account is verified', async () => {
    const silent = await startSilentMailServer();
    world.cleanups.push(() => silent.close());
    const server: ServerEntry = { host: '127.0.0.1', port: String(silent.port), security: 'TLS' };
    await world.start();
    await openAddAccount();
    await fillAccount('jana@gmail.com', 'heslo-aplikacie');
    await fillServers(server, server);

    await fireEvent(screen.getByLabelText('Meno odosielateľa'), 'submitEditing');

    expect(await screen.findByText(VERIFYING)).toBeTruthy();
    expect(screen.getByRole('button', { name: GOOGLE })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: GOOGLE }));
    expect(world.sheet.openings).toEqual([]);

    await act(() => silent.close());

    expect(
      await screen.findByRole('button', { name: SUBMIT, busy: false }, TIMEOUT),
    ).not.toBeDisabled();
    expect(screen.getByRole('button', { name: GOOGLE })).not.toBeDisabled();
    expect(world.sheet.openings).toEqual([]);
    expect(world.stub.grants).toEqual([]);
  });
});
