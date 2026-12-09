import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import {
  fillAccount,
  fillServers,
  openAddAccount,
  openServerSettings,
  securityOption,
  submitAccount,
  typeInto,
} from '../../../../test/support/account-form-driver';
import { z } from 'zod';
import { renderApp } from '../../../../test/support/render-app';

const ChangeTextSchema = z.custom<(text: string) => void>((value) => typeof value === 'function');
const SubmitSchema = z.custom<() => void>((value) => typeof value === 'function');

const clientWithoutAccounts = (): MailClient =>
  createDemoMailClient({ state: { ...buildDemoState(new Date()), accounts: [] } });

const startAddingAccount = async (client: MailClient): Promise<void> => {
  await renderApp(client);
  await openAddAccount();
};

describe('add account', () => {
  it('prefills servers from the e-mail domain', async () => {
    await startAddingAccount(clientWithoutAccounts());

    await typeInto('E-mail', 'jana@firma.sk');
    await openServerSettings();

    expect(screen.getByLabelText('IMAP server')).toHaveDisplayValue('imap.firma.sk');
    expect(screen.getByLabelText('Port IMAP')).toHaveDisplayValue('993');
    expect(screen.getByLabelText('SMTP server')).toHaveDisplayValue('smtp.firma.sk');
    expect(screen.getByLabelText('Port SMTP')).toHaveDisplayValue('465');
    expect(screen.getByRole('header', { name: 'Prijímanie (IMAP)' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Odosielanie (SMTP)' })).toBeTruthy();
  });

  it('keeps every field when several changes arrive before a render', async () => {
    await startAddingAccount(clientWithoutAccounts());
    await openServerSettings();

    const handlers = ['E-mail', 'Heslo', 'Port IMAP'].map((label) =>
      ChangeTextSchema.parse(screen.getByLabelText(label).props.onChangeText),
    );

    await act(() => {
      handlers[0]?.('jana@firma.sk');
      handlers[1]?.('tajne-heslo');
      handlers[2]?.('3993');
    });

    expect(screen.getByLabelText('E-mail')).toHaveDisplayValue('jana@firma.sk');
    expect(screen.getByLabelText('Heslo')).toHaveDisplayValue('tajne-heslo');
    expect(screen.getByLabelText('IMAP server')).toHaveDisplayValue('imap.firma.sk');
    expect(screen.getByLabelText('Port IMAP')).toHaveDisplayValue('3993');
  });

  it('validates the latest values when submit follows a change before a render', async () => {
    const client = clientWithoutAccounts();
    const calls: string[] = [];
    const recording: MailClient = {
      ...client,
      testConnection: (body) => {
        calls.push('testConnection');
        return client.testConnection(body);
      },
    };
    await startAddingAccount(recording);
    await fillAccount('jana@firma.sk', 'tajne-heslo');
    const changeEmail = ChangeTextSchema.parse(screen.getByLabelText('E-mail').props.onChangeText);
    const submitFromKeyboard = SubmitSchema.parse(
      screen.getByLabelText('Meno odosielateľa').props.onSubmitEditing,
    );

    await act(() => {
      changeEmail('jana@');
      submitFromKeyboard();
    });

    expect(
      await screen.findByText('Zadaj platnú e-mailovú adresu, napríklad meno@firma.sk.'),
    ).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it('shows field errors and does not call the server for an invalid e-mail', async () => {
    const client = clientWithoutAccounts();
    const calls: string[] = [];
    const recording: MailClient = {
      ...client,
      testConnection: (body) => {
        calls.push('testConnection');
        return client.testConnection(body);
      },
    };
    await startAddingAccount(recording);

    await fillAccount('jana@', 'tajne-heslo');
    await submitAccount();

    expect(
      await screen.findByText('Zadaj platnú e-mailovú adresu, napríklad meno@firma.sk.'),
    ).toBeTruthy();
    expect(calls).toEqual([]);
    expect(await client.listAccounts()).toEqual([]);
  });

  it('navigates to the inbox after the account is created', async () => {
    const client = clientWithoutAccounts();
    await startAddingAccount(client);

    await fillAccount('jana@firma.sk', 'tajne-heslo');
    await typeInto('Meno odosielateľa', 'Jana Nováková');
    await submitAccount();

    expect(await screen.findByText('Doručená pošta')).toBeTruthy();
    const accounts = await client.listAccounts();
    expect(accounts.map((account) => [account.email, account.senderName])).toEqual([
      ['jana@firma.sk', 'Jana Nováková'],
    ]);
  });

  it('sends the chosen security', async () => {
    const client = clientWithoutAccounts();
    await startAddingAccount(client);

    await fillAccount('jana@firma.sk', 'tajne-heslo');
    await fillServers(
      { host: 'mail.firma.sk', port: '3993', security: 'TLS' },
      { host: 'mail.firma.sk', port: '3587', security: 'STARTTLS' },
    );
    await submitAccount();

    await screen.findByText('Doručená pošta');
    const [account] = await client.listAccounts();
    expect(account?.settings.imap).toEqual({ host: 'mail.firma.sk', port: 3993, secure: true });
    expect(account?.settings.smtp).toEqual({ host: 'mail.firma.sk', port: 3587, secure: false });
  });

  it('takes the security from the preset', async () => {
    await startAddingAccount(clientWithoutAccounts());

    await typeInto('E-mail', 'jana@gmail.com');
    await openServerSettings();

    expect(securityOption('IMAP', 'TLS')).toBeChecked();
    expect(securityOption('SMTP', 'TLS')).toBeChecked();

    await typeInto('E-mail', 'jana@outlook.com');

    expect(securityOption('IMAP', 'TLS')).toBeChecked();
    expect(securityOption('SMTP', 'STARTTLS')).toBeChecked();
  });

  it('keeps the chosen security when the port changes', async () => {
    await startAddingAccount(clientWithoutAccounts());

    await typeInto('E-mail', 'jana@firma.sk');
    await openServerSettings();
    await typeInto('Port SMTP', '587');

    expect(securityOption('SMTP', 'TLS')).toBeChecked();
  });

  it('keeps the security of servers the user customised when the e-mail changes', async () => {
    await startAddingAccount(clientWithoutAccounts());

    await typeInto('E-mail', 'jana@firma.sk');
    await openServerSettings();
    await typeInto('SMTP server', 'mail.firma.sk');
    await typeInto('Port SMTP', '465');
    await typeInto('E-mail', 'jana@outlook.com');

    expect(screen.getByLabelText('SMTP server')).toHaveDisplayValue('mail.firma.sk');
    expect(securityOption('SMTP', 'TLS')).toBeChecked();
    expect(screen.getByLabelText('IMAP server')).toHaveDisplayValue('outlook.office365.com');
    expect(securityOption('IMAP', 'TLS')).toBeChecked();
  });

  it('reveals and announces the invalid server field after a failed submit', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await startAddingAccount(clientWithoutAccounts());

    await fillAccount('jana@firma.sk', 'tajne-heslo');
    await openServerSettings();
    await typeInto('Port IMAP', 'abc');
    await fireEvent.press(screen.getByLabelText('Nastavenia servera'));
    await submitAccount();

    const message = 'Port musí byť číslo, zvyčajne 993 pre IMAP a 465 alebo 587 pre SMTP.';
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByLabelText('Port IMAP')).toHaveDisplayValue('abc');
    expect(announce).toHaveBeenCalledWith(message);
  });

  it('shows a generic problem when the submit fails unexpectedly', async () => {
    const client = clientWithoutAccounts();
    const revoked = Proxy.revocable({}, {});
    revoked.revoke();
    const unreadable = new Error('unreadable');
    Object.setPrototypeOf(unreadable, revoked.proxy);
    await startAddingAccount({
      ...client,
      testConnection: () => Promise.reject(unreadable),
    });

    await fillAccount('jana@firma.sk', 'tajne-heslo');
    await submitAccount();

    expect(await screen.findByText('Účet sa nepodarilo pridať. Skús to znova.')).toBeTruthy();
    expect(screen.getByLabelText('Pokračovať')).not.toBeDisabled();
    expect(await client.listAccounts()).toEqual([]);
  });
});
