import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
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

const SENDER = 'Meno odosielateľa';

describe('IMAP and Google registration in the account form', () => {
  const world = useGoogleAppWorld();

  const openFilledForm = async () => {
    const silent = await startSilentMailServer();
    world.cleanups.push(() => silent.close());
    const server: ServerEntry = { host: '127.0.0.1', port: String(silent.port), security: 'TLS' };
    await world.start();
    await openAddAccount();
    await fillAccount('jana@gmail.com', 'heslo-aplikacie');
    await fillServers(server, server);
    return silent;
  };

  it('starts only the IMAP verification when both are pressed in one frame', async () => {
    const silent = await openFilledForm();
    const sender = screen.getByLabelText(SENDER);
    const google = screen.getByRole('button', { name: GOOGLE });

    await act(async () => {
      await Promise.all([fireEvent(sender, 'submitEditing'), fireEvent.press(google)]);
    });

    expect(await screen.findByText(VERIFYING)).toBeTruthy();
    expect(world.sheet.openings).toEqual([]);
    await act(() => silent.close());
    expect(
      await screen.findByRole('button', { name: SUBMIT, busy: false }, TIMEOUT),
    ).not.toBeDisabled();
    expect(world.sheet.openings).toEqual([]);
    expect(world.stub.grants).toEqual([]);
  });

  it('starts only the Google sign-in when both are pressed in one frame', async () => {
    await openFilledForm();
    world.sheet.hold();
    const sender = screen.getByLabelText(SENDER);
    const google = screen.getByRole('button', { name: GOOGLE });

    await act(async () => {
      await Promise.all([fireEvent.press(google), fireEvent(sender, 'submitEditing')]);
    });

    await waitFor(() => {
      expect(world.sheet.openings).toHaveLength(1);
    });
    expect(screen.queryByText(VERIFYING)).toBeNull();
    expect(screen.getByRole('button', { name: SUBMIT })).toBeDisabled();
    world.sheet.closesSheet = true;
    world.sheet.release();
    expect(
      await screen.findByRole('button', { name: SUBMIT, busy: false, disabled: false }, TIMEOUT),
    ).toBeTruthy();
    expect(screen.queryByText(VERIFYING)).toBeNull();
    expect(world.stub.grants).toEqual([]);
  });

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
