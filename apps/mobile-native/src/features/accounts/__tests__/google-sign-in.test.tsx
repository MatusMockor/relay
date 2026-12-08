import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient } from '@relay/client/demo';
import { screen } from '@testing-library/react-native';
import { openAddAccount, typeInto } from '../../../../test/support/account-form-driver';
import { renderApp } from '../../../../test/support/render-app';

const GOOGLE = 'Prihlásiť sa cez Google';
const IMAP = 'Pridať IMAP účet';

const clientWithoutAccounts = (): MailClient =>
  createDemoMailClient({ state: { ...buildDemoState(new Date()), accounts: [] } });

describe('Google sign-in choices', () => {
  it('offers Google and IMAP on Welcome', async () => {
    await renderApp(clientWithoutAccounts());

    expect(await screen.findByRole('button', { name: GOOGLE })).toBeTruthy();
    expect(screen.getByRole('button', { name: IMAP })).toBeTruthy();
    expect(
      screen.getByText(
        'Prihlás sa cez Google alebo pripoj inú schránku cez IMAP. Nastavenia servera doplníme podľa adresy.',
      ),
    ).toBeTruthy();
  });

  it('offers Google sign-in for a Gmail address in the IMAP form', async () => {
    await renderApp(clientWithoutAccounts());
    await openAddAccount();

    await typeInto('E-mail', 'jana@googlemail.com');
    expect(screen.getByRole('button', { name: GOOGLE })).toBeTruthy();
    await typeInto('E-mail', ' jana@gmail.com ');
    expect(screen.getByRole('button', { name: GOOGLE })).toBeTruthy();
    expect(screen.getByText('Pri IMAP použi heslo aplikácie.')).toBeTruthy();
  });

  it('offers no Google sign-in for an Outlook address', async () => {
    await renderApp(clientWithoutAccounts());
    await openAddAccount();

    for (const email of ['jana@outlook.com', 'jana@hotmail.com']) {
      await typeInto('E-mail', email);
      expect(screen.queryByRole('button', { name: GOOGLE })).toBeNull();
    }
  });
});
