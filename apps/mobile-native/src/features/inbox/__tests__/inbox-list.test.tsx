import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { rowTimeOf } from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import { act, render, screen, waitFor, within } from '@testing-library/react-native';
import {
  chooseAccount,
  findRowFor,
  reachListEnd,
  rowFor,
  rowLabelOf,
} from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';
import { ThreadRow } from '../ThreadRow';

const demoInbox = async (): Promise<readonly ThreadSummary[]> => {
  const { items } = await createDemoMailClient().listThreads({ view: 'inbox', limit: 200 });
  return items;
};

const inboxThread = async (subject: string): Promise<ThreadSummary | undefined> =>
  (await demoInbox()).find((thread) => thread.subject === subject);

const spokenTime = (thread: ThreadSummary): string => rowTimeOf(thread, 'inbox', new Date()).spoken;

describe('inbox list', () => {
  it('shows sender, subject with Jira key, time and snippet', async () => {
    const thread = await inboxThread('Filtrovanie objednávok v API');
    expect(thread).toBeDefined();
    if (thread === undefined) {
      return;
    }

    await renderApp(createDemoMailClient());

    const row = await findRowFor('WEB-482 Filtrovanie objednávok v API');
    expect(within(row).getByText('Peter Novák')).toBeTruthy();
    expect(within(row).getByText('WEB-482 Filtrovanie objednávok v API')).toBeTruthy();
    expect(within(row).getByText(rowTimeOf(thread, 'inbox', new Date()).text)).toBeTruthy();
    expect(within(row).getByText(thread.snippet)).toBeTruthy();
  });

  it('names the Jira actor before the latest sender', async () => {
    const thread = await inboxThread('Filtrovanie objednávok v API');
    expect(thread).toBeDefined();
    if (thread === undefined) {
      return;
    }
    const replied = {
      ...thread,
      jiraActor: 'Jira Automat',
      lastSender: { name: 'Jana', email: 'jana@firma.sk' },
    };

    await render(<ThreadRow thread={replied} now={new Date()} />);

    expect(screen.getByText('Jira Automat')).toBeTruthy();
    expect(screen.queryByText('Jana')).toBeNull();
  });

  it('marks unread rows for VoiceOver', async () => {
    const read = await inboxThread('Obed v piatok?');
    expect(read).toBeDefined();
    if (read === undefined) {
      return;
    }

    await renderApp(createDemoMailClient());

    const unreadRow = await findRowFor('Code review: refaktor platobnej brány');
    expect(rowLabelOf(unreadRow)).toMatch(
      /^Neprečítané, Martin Hudec, Code review: refaktor platobnej brány, /,
    );
    expect(rowLabelOf(rowFor('Obed v piatok?'))).toBe(
      ['Tomáš Baláž', 'Obed v piatok?', spokenTime(read), 'účet eFabrica'].join(', '),
    );
  });

  it('shows the account name only in all accounts', async () => {
    await renderApp(createDemoMailClient());

    const unified = await findRowFor('Obed v piatok?');
    expect(within(unified).getByText('eFabrica')).toBeTruthy();
    expect(rowLabelOf(unified)).toContain('účet eFabrica');

    await chooseAccount('Všetky účty', 'eFabrica');

    const scoped = await findRowFor('Obed v piatok?');
    expect(screen.queryByRole('button', { name: /Nedeľný obed/ })).toBeNull();
    expect(within(scoped).queryByText('eFabrica')).toBeNull();
    expect(rowLabelOf(scoped)).not.toContain('účet');
  });

  it('loads the next page at the end of the list', async () => {
    const demo = createDemoMailClient();
    const gate: { release: () => void } = { release: () => undefined };
    const nextPage = new Promise<void>((resolve) => {
      gate.release = resolve;
    });
    const client: MailClient = {
      ...demo,
      listThreads: async (params) => {
        if (params.cursor !== undefined) {
          await nextPage;
        }
        return demo.listThreads({ ...params, limit: 4 });
      },
    };

    await renderApp(client);
    await waitFor(() => {
      expect(screen.getAllByTestId('thread-row')).toHaveLength(4);
    });

    await act(() => {
      reachListEnd();
    });

    expect(await screen.findByLabelText('Načítavam ďalšie správy...')).toBeTruthy();

    await act(() => {
      gate.release();
    });

    await waitFor(() => {
      expect(screen.getAllByTestId('thread-row')).toHaveLength(8);
    });
    expect(screen.queryByLabelText('Načítavam ďalšie správy...')).toBeNull();
  });
});
