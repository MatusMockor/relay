import { buildDemoState, createDemoMailClient, demoIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  chooseAccount,
  chooseFolder,
  findRowFor,
  rowFor,
} from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';

const PERSONAL_INBOX_THREADS = 5;
const TRASHED_SUBJECT = 'Posledné lístky na BA Dev Days';
const SPAM_SUBJECT = 'Zarobte 5 000 € týždenne bez rizika';
const INBOX_THREADS_WITHOUT_PERSONAL = 9;
const LIST_LOAD = { timeout: 10_000, interval: 50 };

jest.setTimeout(30_000);

describe('inbox pickers', () => {
  it('switches to Archív from the folder picker', async () => {
    await renderApp(createDemoMailClient());
    await findRowFor('Obed v piatok?', LIST_LOAD);

    await fireEvent.press(screen.getByRole('button', { name: 'Priečinok: Doručená pošta' }));

    expect(await screen.findByText('Priečinok')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Doručená pošta' })).toBeSelected();
    expect(screen.getByRole('button', { name: 'Archív' })).not.toBeSelected();
    ['Pripomenuté', 'Hotovo', 'Odoslané', 'Spam', 'Kôš'].forEach((label) => {
      expect(screen.getByRole('button', { name: label })).toBeTruthy();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Archív' }));

    expect(await screen.findByRole('button', { name: 'Priečinok: Archív' })).toBeTruthy();
    expect(await findRowFor('Merge request !409 bol zlúčený', LIST_LOAD)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Obed v piatok\?/ })).toBeNull();
    expect(screen.queryByText('Priečinok')).toBeNull();
  });

  it('lists Kôš without swipe actions', async () => {
    await renderApp(createDemoMailClient());
    await findRowFor('Obed v piatok?');

    await chooseFolder('Doručená pošta', 'Kôš');

    const row = await findRowFor(TRASHED_SUBJECT);
    expect(row.props.accessibilityActions).toBeUndefined();
    expect(screen.queryByRole('button', { name: /Obed v piatok\?/ })).toBeNull();
  });

  it('lists Spam', async () => {
    await renderApp(createDemoMailClient());
    await findRowFor('Obed v piatok?');

    await chooseFolder('Doručená pošta', 'Spam');

    expect(await findRowFor(SPAM_SUBJECT)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Obed v piatok\?/ })).toBeNull();
  });

  it('switches to one account and back to Všetky účty', async () => {
    await renderApp(createDemoMailClient());
    await findRowFor('Obed v piatok?');

    await chooseAccount('Všetky účty', 'Osobný');

    await waitFor(() => {
      expect(screen.getAllByTestId('thread-row')).toHaveLength(PERSONAL_INBOX_THREADS);
    });
    expect(rowFor('Nedeľný obed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Obed v piatok\?/ })).toBeNull();

    await chooseAccount('Osobný', 'Všetky účty');

    expect(await findRowFor('Obed v piatok?')).toBeTruthy();
    expect(rowFor('Nedeľný obed')).toBeTruthy();
  });

  it('falls back to Všetky účty when the selected account is removed', async () => {
    const client = createDemoMailClient();
    await renderApp(client);
    await findRowFor('Obed v piatok?');
    await chooseAccount('Všetky účty', 'Osobný');
    await waitFor(() => {
      expect(screen.getAllByTestId('thread-row')).toHaveLength(PERSONAL_INBOX_THREADS);
    });

    await act(() => client.removeAccount(demoIds.account('os')));

    expect(await screen.findByRole('button', { name: 'Účet: Všetky účty' })).toBeTruthy();
    expect(await findRowFor('Obed v piatok?')).toBeTruthy();
    await waitFor(() => {
      expect(screen.getAllByTestId('thread-row')).toHaveLength(INBOX_THREADS_WITHOUT_PERSONAL);
    });
    expect(screen.queryByRole('button', { name: /Nedeľný obed/ })).toBeNull();
  });

  it('keeps the account when the folder changes', async () => {
    await renderApp(createDemoMailClient());
    await findRowFor('Obed v piatok?');
    await chooseAccount('Všetky účty', 'Osobný');

    await chooseFolder('Doručená pošta', 'Archív');

    expect(await findRowFor('Acme: podpísaná zmluva')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Nové menu na web/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Účet: Osobný' })).toBeTruthy();
  });

  it('shows the account control with one account', async () => {
    const state = buildDemoState(new Date());
    const single = { ...state, accounts: state.accounts.slice(0, 1) };

    await renderApp(createDemoMailClient({ state: single }));
    await screen.findAllByTestId('thread-row');

    expect(screen.getByRole('button', { name: 'Priečinok: Doručená pošta' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Účet: Všetky účty' })).toBeTruthy();
  });
});
