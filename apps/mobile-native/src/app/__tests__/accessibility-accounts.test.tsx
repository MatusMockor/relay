import { MailClientError } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import { screen } from '@testing-library/react-native';
import {
  expectNoProblems,
  failLoginOf,
  pressButton,
} from '../../../test/support/accessibility-screens';
import { openAddAccount, typeInto } from '../../../test/support/account-form-driver';
import {
  ACCOUNTS_TITLE,
  MANAGE_ACCOUNTS,
  openAccountsFromPicker,
} from '../../../test/support/accounts-driver';
import { heldAccountClient } from '../../../test/support/demo-google-sign-in';
import { demoClientWith } from '../../../test/support/demo-threads';
import { renderApp } from '../../../test/support/render-app';

const KEPT = new Set([demoIds.account('efa'), demoIds.account('fl')]);
const LOGIN_PROBLEM = 'Freelance, meno@studio.sk, Účet sa nevie prihlásiť';
const GOOGLE = 'Prihlásiť sa cez Google';
const DUPLICATE = 'Tento účet už máš pridaný.';
const duplicate = () =>
  new MailClientError({ code: 'conflict', message: 'Account already exists' });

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
});

describe('accessibility audit of the sign-in choices', () => {
  it('names the choices on Welcome while signing in and with a problem', async () => {
    const held = heldAccountClient();
    await renderApp(held.client);
    await screen.findByRole('button', { name: GOOGLE });
    expectNoProblems(2);

    await pressButton(GOOGLE);
    expect(screen.getByRole('button', { name: GOOGLE })).toBeBusy();
    expect(screen.getByText('Prihlasujem cez Google...')).toBeTruthy();
    expectNoProblems(2);

    held.fail(duplicate());
    await screen.findByText(DUPLICATE);
    expectNoProblems(2);
  });

  it('names the choices on Účty while signing in and with a problem', async () => {
    const held = heldAccountClient(twoAccountsOneFailing());
    await renderApp(held.client);
    await openAccountsFromPicker();
    expectNoProblems(6);

    await pressButton(GOOGLE);
    expect(screen.getByRole('button', { name: GOOGLE })).toBeBusy();
    expectNoProblems(6);

    held.fail(duplicate());
    await screen.findByText(DUPLICATE);
    expectNoProblems(6);
  });

  it('names the Gmail hint in the IMAP form while signing in and with a problem', async () => {
    const held = heldAccountClient();
    await renderApp(held.client);
    await openAddAccount();
    await typeInto('E-mail', 'jana@gmail.com');
    await screen.findByRole('button', { name: GOOGLE });
    expectNoProblems(6);

    await pressButton(GOOGLE);
    expect(screen.getByRole('button', { name: GOOGLE })).toBeBusy();
    expectNoProblems(6);

    held.fail(duplicate());
    await screen.findByText(DUPLICATE);
    expectNoProblems(6);
  });
});
