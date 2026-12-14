import { demoIds } from '@relay/client/demo';
import { screen } from '@testing-library/react-native';
import {
  expectNoProblems,
  failLoginOf,
  pressButton,
} from '../../../test/support/accessibility-screens';
import { ACCOUNTS_TITLE, MANAGE_ACCOUNTS } from '../../../test/support/accounts-driver';
import { demoClientWith } from '../../../test/support/demo-threads';
import { renderApp } from '../../../test/support/render-app';

const KEPT = new Set([demoIds.account('efa'), demoIds.account('fl')]);
const LOGIN_PROBLEM = 'Freelance, meno@studio.sk, Účet sa nevie prihlásiť';

const GMAIL = demoIds.account('os');

const gmailFailingWith = (tokenReason: string) =>
  demoClientWith((state) => {
    state.accounts = state.accounts.map((account) =>
      account.id === GMAIL
        ? {
            ...account,
            status: 'error',
            lastError: `Could not connect to ${account.email}: Google token request failed: ${tokenReason}`,
          }
        : account,
    );
  });

const twoAccountsOneFailing = () =>
  demoClientWith((state) => {
    state.accounts = state.accounts.filter((account) => KEPT.has(account.id));
    failLoginOf('fl')(state);
  });

describe('accessibility audit of Účty', () => {
  it('names Spravovať účty and every control on Účty with a failing account', async () => {
    await renderApp(twoAccountsOneFailing());
    await pressButton('Účet: Všetky účty');
    await screen.findByRole('button', { name: MANAGE_ACCOUNTS });
    expectNoProblems(4);

    await pressButton(MANAGE_ACCOUNTS);
    await screen.findByRole('header', { name: ACCOUNTS_TITLE });
    expect(screen.getByRole('button', { name: LOGIN_PROBLEM })).toBeTruthy();
    expectNoProblems(5);
  });

  it('names Pridať účet and every choice on the add sheet', async () => {
    await renderApp(twoAccountsOneFailing());
    await pressButton('Účet: Všetky účty');
    const add = await screen.findByRole('button', { name: 'Pridať účet' });
    expect(screen.getByHintText('Ponúkne prihlásenie cez Google alebo pridanie IMAP účtu')).toBe(
      add,
    );
    expectNoProblems(5);

    await pressButton('Pridať účet');
    await screen.findByRole('header', { name: 'Pridať účet' });
    expect(screen.getByRole('button', { name: 'Prihlásiť sa cez Google' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pridať IMAP účet' })).toBeTruthy();
    expectNoProblems(2);
  });

  it.each([
    ['login', 'invalid_grant', 'Osobný, meno@gmail.com, Účet sa nevie prihlásiť'],
    [
      'configuration',
      'invalid_client',
      'Osobný, meno@gmail.com, Prihlásenie cez Google je nesprávne nastavené',
    ],
  ])('names the banner and the Účty row of a Gmail %s problem', async (_state, reason, row) => {
    await renderApp(gmailFailingWith(reason));
    await screen.findByText(/meno@gmail\.com/);
    expectNoProblems(4);

    await pressButton('Účet: Všetky účty');
    await pressButton(MANAGE_ACCOUNTS);
    await screen.findByRole('header', { name: ACCOUNTS_TITLE });
    expect(screen.getByLabelText(row)).toBeTruthy();
    expectNoProblems(5);
  });
});
