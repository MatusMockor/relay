import { MAIN_TAB_LABEL, splitsInScope } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import type { MailView } from '@relay/client/mobile';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '../src/composition/AppProviders';
import { useAccountScope } from '../src/mail/use-account-scope';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { failingUntil, listClient, pagedBy } from './support/list-clients';
import {
  expectRows,
  rows,
  rowSubjects,
  selectedSplits,
  splitButtons,
  splitNames,
  subjectsOf,
  tap,
} from './support/mail-list';
import { renderMobile, testDependencies } from './support/render-mobile';

const FOLDERS: readonly (readonly [string, MailView])[] = [
  ['Doručená pošta', 'inbox'],
  ['Pripomenuté', 'reminders'],
  ['Hotovo', 'done'],
  ['Archív', 'archive'],
  ['Odoslané', 'sent'],
];

describe('mail list', () => {
  it('shows the same inbox threads as the demo client', async () => {
    const { client } = renderMobile();
    await expectRows((await client.listThreads({ view: 'inbox' })).items);
  });

  it('never shows AI one-liners', async () => {
    const { client, container } = renderMobile();
    const { items } = await client.listThreads({ view: 'inbox' });
    const oneLiners = items.flatMap(({ aiOneLiner }) => (aiOneLiner === null ? [] : [aiOneLiner]));
    expect(oneLiners.length).toBeGreaterThan(0);
    await expectRows(items);
    oneLiners.forEach((text) => {
      expect(container.innerHTML).not.toContain(text);
    });
    expect(rows().map((row) => row.querySelector('.m-row-snippet')?.textContent)).toEqual(
      items.map(({ snippet }) => snippet),
    );
  });

  it('matches the desktop split tabs', async () => {
    const { client } = renderMobile();
    const splits = splitsInScope(await client.listSplits(), 'all');
    const pages = await Promise.all(
      splits.map(({ id }) => client.listThreads({ view: 'inbox', splitId: id })),
    );
    const names = [MAIN_TAB_LABEL, ...splits.map(({ name }) => name)];
    expect(pages.every(({ items }) => items.length > 0)).toBe(true);
    await waitFor(() => {
      expect(splitNames()).toEqual(names);
    });
    expect(screen.queryByRole('button', { name: /Moje úlohy/ })).toBeNull();
    const main = await client.listThreads({ view: 'inbox' });
    expect(splitButtons().map((button) => Number(button.querySelector('b')?.textContent))).toEqual(
      [main, ...pages].map(({ items }) => items.filter(({ unread }) => unread).length),
    );

    const clients = splits.findIndex(({ id }) => id === demoIds.split('clients'));
    const emptied = pages[clients]?.items ?? [];
    expect(emptied.length).toBeGreaterThan(0);
    tap(/^Klienti/);
    await expectRows(emptied);
    await act(async () => {
      await Promise.all(emptied.map(({ id }) => client.applyThreadAction(id, { type: 'done' })));
    });
    expect(await screen.findByText('V splite Klienti je všetko vybavené.')).toBeDefined();
    expect(splitNames()).toEqual(names);
    expect(selectedSplits()).toEqual(['Klienti']);
    tap(/^Dôležité/);
    expect(splitNames()).toEqual(names.filter((name) => name !== 'Klienti'));
  });

  it('filters by account', async () => {
    const { client, queryClient, platform } = renderMobile();
    const account = (await client.listAccounts()).find(({ id }) => id === demoIds.account('os'));
    expect(account).toBeDefined();
    const { items } = await client.listThreads({ view: 'inbox', accountId: account?.id });
    expect(items.every(({ accountId }) => accountId === account?.id)).toBe(true);
    await screen.findByRole('button', { name: 'Účet: Všetky účty' });
    tap('Účet: Všetky účty');
    tap(account?.displayName ?? '');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Účet: Osobný' })).toBeDefined();
    await expectRows(items);

    const dependencies = testDependencies({ client, platform });
    const { result } = renderHook(useAccountScope, {
      wrapper: ({ children }: { readonly children: ReactNode }) => (
        <AppProviders dependencies={dependencies} queryClient={queryClient}>
          {children}
        </AppProviders>
      ),
    });
    (['tasks', 'search', 'mail'] as const).forEach((tab) => {
      act(() => {
        useMobileUi.getState().selectTab(tab);
      });
      expect(useMobileUi.getState().scope).toBe(account?.id);
      expect(result.current).toMatchObject({ current: account, unified: false });
    });
    expect(rowSubjects()).toEqual(subjectsOf(items));
  });

  it('falls back to Dôležité when the account changes', async () => {
    const { calls, client } = listClient();
    renderMobile({ client });
    const jira = { view: 'inbox', splitId: demoIds.split('jira') } as const;
    const work = (await client.listThreads({ view: 'inbox', accountId: demoIds.account('fl') }))
      .items;
    await screen.findByRole('button', { name: /^Jira/ });
    tap(/^Jira/);
    await expectRows((await client.listThreads(jira)).items);
    calls.length = 0;
    tap('Účet: Všetky účty');
    tap('Freelance');
    expect(useMobileUi.getState().splitId).toBeNull();
    expect(selectedSplits()).toEqual([MAIN_TAB_LABEL]);
    await expectRows(work);
    expect(splitNames()).not.toContain('Jira');
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter(({ splitId }) => splitId === jira.splitId)).toEqual([]);
  });

  it('switches folders', async () => {
    const { client } = renderMobile();
    let current = 'Doručená pošta';
    for (const [label, view] of [...FOLDERS.slice(1), ...FOLDERS.slice(0, 1)]) {
      tap(current);
      const sheet = within(screen.getByRole('dialog', { name: 'Priečinok' }));
      const choices = sheet.getAllByRole('button').slice(1);
      expect(choices.map(({ textContent }) => textContent)).toEqual(FOLDERS.map(([name]) => name));
      expect(sheet.getByRole('button', { pressed: true }).textContent).toBe(current);
      fireEvent.click(sheet.getByRole('button', { name: label }));
      current = label;
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('heading', { name: label })).toBeDefined();
      await expectRows((await client.listThreads({ view })).items);
      expect(screen.queryAllByRole('group', { name: 'Záložky doručenej pošty' })).toHaveLength(
        view === 'inbox' ? 1 : 0,
      );
    }
  });

  it('loads another page from the cursor', async () => {
    const { base, calls, client } = listClient(pagedBy(5));
    const { items } = await base.listThreads({ view: 'inbox' });
    expect(items.length).toBeGreaterThan(5);
    renderMobile({ client });
    await expectRows(items.slice(0, 5));
    tap('Načítať ďalšie');
    await expectRows(items.slice(0, 10));
    expect(calls.filter(({ cursor }) => cursor !== undefined)).toEqual([
      expect.objectContaining({ view: 'inbox', cursor: '5' }),
    ]);
  });

  it('retries a failed list', async () => {
    const gate = { open: false };
    const { base, client } = listClient(failingUntil(gate, 'Spojenie zlyhalo'));
    const { items } = await base.listThreads({ view: 'inbox' });
    renderMobile({ client });
    expect(await screen.findByRole('button', { name: 'Skúsiť znova' })).toBeDefined();
    expect(screen.getByText('Spojenie zlyhalo')).toBeDefined();
    expect(rows()).toEqual([]);
    gate.open = true;
    tap('Skúsiť znova');
    await expectRows(items);
    expect(screen.queryByText('Spojenie zlyhalo')).toBeNull();
  });
});
