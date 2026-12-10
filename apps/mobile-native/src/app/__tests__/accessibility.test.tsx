import type { MailClient } from '@relay/client';
import { fireEvent, screen } from '@testing-library/react-native';
import {
  auditedClient,
  expectNoProblems,
  failLoginOf,
  openThreadOf,
  pressButton,
} from '../../../test/support/accessibility-screens';
import { openAddAccount, openServerSettings } from '../../../test/support/account-form-driver';
import { navigateInAct, startNewMail, typeInto } from '../../../test/support/composer-driver';
import {
  demoClientWith,
  LONG_THREAD_SUBJECT,
  NEWSLETTER_SUBJECT,
} from '../../../test/support/demo-threads';
import { TRASHED_SUBJECT } from '../../../test/support/delete-forever-driver';
import { chooseFolder, findRowFor } from '../../../test/support/inbox-driver';
import { renderApp, testServices } from '../../../test/support/render-app';
import { openSearchTab, typeSearch } from '../../../test/support/search-driver';
import {
  SERVER_FAILED,
  SERVER_TITLE,
  SERVER_WAIT,
  serverRowLabels,
} from '../../../test/support/server-search-driver';
import { openTasksTab } from '../../../test/support/tasks-driver';
import { findToastAction } from '../../../test/support/toast-driver';
import { rootNavigation } from '../../navigation/root-navigation';

const MORNING = new Date(2026, 11, 8, 10, 0);

const renderAt = (client: MailClient) =>
  renderApp(client, testServices(client, { now: () => MORNING }));

const renderInbox = async (failing = false) => {
  const client = auditedClient(failing);
  await renderAt(client);
  await findRowFor(NEWSLETTER_SUBJECT);
  return client;
};

describe('accessibility audit', () => {
  it('names every control on the onboarding screens', async () => {
    await renderAt(demoClientWith((state) => (state.accounts = [])));
    await screen.findByLabelText('Pridať IMAP účet');
    expectNoProblems(1);

    await openAddAccount();
    await openServerSettings();
    expectNoProblems(13);
  });

  it('names the login problem banner and every control on Opraviť heslo', async () => {
    await renderAt(demoClientWith(failLoginOf('efa')));
    await screen.findByText(/sa nevie prihlásiť/);
    await findRowFor(NEWSLETTER_SUBJECT);
    expectNoProblems(18);

    await pressButton('Opraviť heslo');
    await screen.findByRole('header', { name: 'Opraviť heslo' });
    expectNoProblems(2);
  });

  it('names every control on Pošta, its pickers and its toast', async () => {
    await renderInbox();
    expectNoProblems(17);

    await pressButton('Priečinok: Doručená pošta');
    await screen.findByRole('header', { name: 'Priečinok' });
    expectNoProblems(7);
    await pressButton('Doručená pošta');

    await pressButton('Účet: Všetky účty');
    await screen.findByRole('header', { name: 'Účet' });
    expectNoProblems(5);
    await pressButton('Všetky účty');

    await fireEvent(await findRowFor(NEWSLETTER_SUBJECT), 'accessibilityAction', {
      nativeEvent: { actionName: 'done' },
    });
    await findToastAction('Späť');
    expectNoProblems(18);
  });

  it('names every control in the thread, the reminder sheet and Pridať úlohu', async () => {
    const client = await renderInbox();
    const threadId = await openThreadOf(client, NEWSLETTER_SUBJECT);
    await screen.findByRole('button', { name: 'Otvoriť zmluva.pdf' });
    await screen.findByText('Obrázky z internetu sú skryté.');
    expectNoProblems(8);

    await pressButton('Pridať úlohu');
    await screen.findByRole('header', { name: 'Pridať úlohu' });
    expectNoProblems(7);

    await navigateInAct(() => {
      rootNavigation.navigate('Reminder', { threadId, from: 'thread' });
    });
    await screen.findByRole('header', { name: 'Pripomenúť' });
    expectNoProblems(4);
  });

  it('names every control in a thread in Kôš', async () => {
    await renderInbox();
    await chooseFolder('Doručená pošta', 'Kôš');
    await fireEvent.press(await findRowFor(TRASHED_SUBJECT));
    await screen.findByRole('button', { name: 'Vymazať natrvalo' });
    expectNoProblems(4);
  });

  it('names every control in a long plain text thread', async () => {
    const client = await renderInbox();
    await openThreadOf(client, LONG_THREAD_SUBJECT);
    await screen.findByText('Zobraziť citovaný text');
    expect(screen.getAllByTestId('collapsed-message').length).toBeGreaterThan(0);
    expectNoProblems(10);
  });

  it('names every control in the composer and the sender picker', async () => {
    await renderInbox();
    await startNewMail();
    await typeInto('Komu', 'jana@firma.sk, nie-adresa, ');
    await screen.findAllByTestId('recipient-chip');
    expectNoProblems(8);

    await fireEvent.press(screen.getByRole('button', { name: /^Od: / }));
    await screen.findByRole('header', { name: 'Od' });
    expectNoProblems(3);
  });

  it('names every control on Úlohy and Hľadať', async () => {
    await renderInbox();
    await openTasksTab();
    await screen.findAllByTestId('task-row');
    expectNoProblems(21);

    await openSearchTab();
    expectNoProblems(5);
    await typeSearch('DPH');
    await screen.findByRole('header', { name: SERVER_TITLE });
    await screen.findByText('DPH 07/2025', {}, SERVER_WAIT);
    expect(serverRowLabels().length).toBeGreaterThan(0);
    expectNoProblems(10);
  });

  it('names every control when the server search fails', async () => {
    await renderInbox(true);
    await openSearchTab();
    await typeSearch('DPH');
    expect(await screen.findByText(SERVER_FAILED, {}, SERVER_WAIT)).toBeTruthy();
    expectNoProblems(8);
  });
});
