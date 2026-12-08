import { screen } from '@testing-library/react-native';
import { expectNoProblems, pressButton } from '../../../test/support/accessibility-screens';
import { openAddAccount, typeInto } from '../../../test/support/account-form-driver';
import { openAccountsFromPicker } from '../../../test/support/accounts-driver';
import { accountBody } from '../../../test/support/accounts-world';
import { useGoogleAppWorld } from '../../../test/support/google-app-world';
import { createGreenMailMailbox } from '../../../test/support/greenmail-mailbox';

const GOOGLE = 'Prihlásiť sa cez Google';
const GOOGLE_BUSY = 'Prihlasujem cez Google...';
const DENIED = 'Prístup k pošte v Google účte nebol povolený.';
const TIMEOUT = { timeout: 20_000, interval: 100 };

jest.setTimeout(60_000);

describe('accessibility audit of the sign-in choices', () => {
  const world = useGoogleAppWorld();

  const auditWhileSigningIn = async (atLeast: number): Promise<void> => {
    expectNoProblems(atLeast);
    world.sheet.hold();
    await pressButton(GOOGLE);
    expect(screen.getByRole('button', { name: GOOGLE_BUSY })).toBeBusy();
    expectNoProblems(atLeast);

    world.stub.behavior.auth = 'deny';
    world.sheet.release();
    await screen.findByText(DENIED, {}, TIMEOUT);
    expectNoProblems(atLeast);
  };

  it('names the choices on Welcome while signing in and with a problem', async () => {
    await world.start();
    await screen.findByRole('button', { name: GOOGLE });

    await auditWhileSigningIn(2);
  });

  it('names the choices on Účty while signing in and with a problem', async () => {
    const imap = await createGreenMailMailbox();
    world.cleanups.push(() => imap.remove());
    await world.start({
      before: async (client) => {
        await client.createAccount(accountBody(imap, 'IMAP'));
      },
    });
    await openAccountsFromPicker();

    await auditWhileSigningIn(4);
  });

  it('names the Gmail hint in the IMAP form while signing in and with a problem', async () => {
    await world.start();
    await openAddAccount();
    await typeInto('E-mail', 'jana@gmail.com');
    await screen.findByRole('button', { name: GOOGLE });

    await auditWhileSigningIn(6);
  });
});
