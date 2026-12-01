import { MAIN_TAB_LABEL } from '@relay/client';
import { createDemoMailClient, demoIds } from '@relay/client/demo';
import { applyRealtimeEvent, queryKeys } from '@relay/client/react';
import type { MailAccount } from '@relay/shared';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { Profiler } from 'react';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '../src/composition/AppProviders';
import { MobileShell } from '../src/shell/MobileShell';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { failingUntil, heldBy, hold, listClient } from './support/list-clients';
import {
  expectRows,
  rowSubjects,
  selectedSplits,
  splitButtons,
  splitNames,
  subjectsOf,
  tap,
} from './support/mail-list';
import { renderMobile, testDependencies, testQueryClient } from './support/render-mobile';

const jira = demoIds.split('jira');
const work = demoIds.account('efa');

interface Frame {
  readonly account: string | null;
  readonly selected: readonly string[];
  readonly subjects: readonly string[];
}

const accountName = (): string | null =>
  screen.queryByRole('button', { name: /^Účet: / })?.getAttribute('aria-label') ?? null;

const renderFrames = () => {
  const frames: Frame[] = [];
  const client = createDemoMailClient();
  const queryClient = testQueryClient();
  render(
    <AppProviders dependencies={testDependencies({ client })} queryClient={queryClient}>
      <Profiler
        id="mobile"
        onRender={() => {
          const group = screen.queryByRole('group', { name: 'Záložky doručenej pošty' });
          frames.push({
            account: accountName(),
            selected: group === null ? [] : selectedSplits(),
            subjects: rowSubjects(),
          });
        }}
      >
        <MobileShell />
      </Profiler>
    </AppProviders>,
  );
  return { client, frames, queryClient };
};

const openJira = async (client: ReturnType<typeof createDemoMailClient>) => {
  const { items } = await client.listThreads({ view: 'inbox', splitId: jira });
  await screen.findByRole('button', { name: /^Jira/ });
  tap(/^Jira/);
  await expectRows(items);
  return subjectsOf(items);
};

const expectNoJiraFrame = (frames: readonly Frame[], jiraRows: readonly string[]): void => {
  expect(frames.length).toBeGreaterThan(0);
  frames.forEach(({ selected, subjects }) => {
    expect(selected).toEqual([MAIN_TAB_LABEL]);
    expect(subjects).not.toEqual(jiraRows);
  });
};

describe('split fallback', () => {
  it('shows no frame of a split that the new account does not have', async () => {
    const { client, frames } = renderFrames();
    const jiraRows = await openJira(client);
    frames.length = 0;
    act(() => {
      useMobileUi.setState({ scope: demoIds.account('fl') });
    });
    expect(useMobileUi.getState()).toMatchObject({ splitId: null });
    await expectRows(
      (await client.listThreads({ view: 'inbox', accountId: demoIds.account('fl') })).items,
    );
    expectNoJiraFrame(frames, jiraRows);
  });

  it('shows no frame of a split that was removed', async () => {
    const { client, frames, queryClient } = renderFrames();
    const jiraRows = await openJira(client);
    const splits = (await client.listSplits()).filter(({ id }) => id !== jira);
    frames.length = 0;
    act(() => {
      applyRealtimeEvent(queryClient, {
        type: 'splits.updated',
        at: new Date().toISOString(),
        data: { splits },
      });
    });
    await waitFor(() => {
      expect(useMobileUi.getState().splitId).toBeNull();
    });
    await expectRows((await client.listThreads({ view: 'inbox' })).items);
    expect(splitNames()).not.toContain('Jira');
    expectNoJiraFrame(frames, jiraRows);
  });

  it('keeps a split whose list failed reachable', async () => {
    const gate = { open: false };
    const { base, client } = listClient(
      failingUntil(gate, 'Spojenie zlyhalo', ({ splitId }) => splitId === jira),
    );
    renderMobile({ client });
    const name = await screen.findByRole('button', { name: 'Jira' });
    expect(name.querySelector('b')).toBeNull();
    tap('Jira');
    await screen.findByText('Spojenie zlyhalo');
    gate.open = true;
    tap('Skúsiť znova');
    await expectRows((await base.listThreads({ view: 'inbox', splitId: jira })).items);
  });

  it('shows no counts of the previous account while the new lists load', async () => {
    const held = hold();
    const account = demoIds.account('os');
    const { base, client } = listClient(heldBy(held, ({ accountId }) => accountId === account));
    const { items } = await base.listThreads({ view: 'inbox', accountId: account });
    renderMobile({ client });
    await screen.findByRole('button', { name: /^Ostatné, / });
    await screen.findByRole('button', { name: /^Dôležité, / });
    act(() => {
      useMobileUi.getState().selectScope(account);
    });
    expect(splitButtons().map(({ textContent }) => textContent)).toEqual([MAIN_TAB_LABEL]);
    held.release();
    await expectRows(items);
    expect(await screen.findByRole('button', { name: /^Ostatné/ })).toBeDefined();
  });

  it('keeps the split when the same account is chosen again', async () => {
    const { client } = renderMobile();
    await openJira(client);
    tap('Účet: Všetky účty');
    tap('Všetky účty');
    expect(useMobileUi.getState()).toMatchObject({ scope: 'all', splitId: jira });
  });
});

describe('account scope', () => {
  it('falls back to all accounts when the selected account disappears', async () => {
    const { client, frames } = renderFrames();
    await screen.findByRole('button', { name: 'Účet: Všetky účty' });
    act(() => {
      useMobileUi.getState().selectScope(work);
    });
    const jiraRows = await openJira(client);
    frames.length = 0;
    await act(() => client.removeAccount(work));
    expect(await screen.findByRole('button', { name: 'Účet: Všetky účty' })).toBeDefined();
    expect(useMobileUi.getState()).toMatchObject({ scope: 'all', splitId: null });
    const { items } = await client.listThreads({ view: 'inbox' });
    expect(items.some(({ accountId }) => accountId === work)).toBe(false);
    await expectRows(items);
    expectNoJiraFrame(
      frames.filter(({ account }) => account === 'Účet: Všetky účty'),
      jiraRows,
    );
  });

  it('distinguishes accounts that share a name by email', async () => {
    const { client, queryClient } = renderMobile();
    const [first, second] = await client.listAccounts();
    expect(second).toBeDefined();
    await screen.findByRole('button', { name: 'Účet: Všetky účty' });
    const displayName = first?.displayName ?? '';
    await act(async () => {
      await client.updateAccount(second?.id ?? work, { displayName });
      await queryClient.invalidateQueries({ queryKey: queryKeys.accounts() });
    });
    tap('Účet: Všetky účty');
    const sheet = within(screen.getByRole('dialog', { name: 'Účet' }));
    expect(sheet.getByRole('button', { pressed: true }).textContent).toContain('Všetky účty');
    [first, second].forEach((account) => {
      expect(
        sheet.getByRole('button', { name: `${displayName} (${account?.email ?? ''})` }),
      ).toBeDefined();
    });
    tap(`${displayName} (${second?.email ?? ''})`);
    expect(
      screen.getByRole('button', { name: `Účet: ${displayName} (${second?.email ?? ''})` }),
    ).toBeDefined();
  });

  it('hides the account control and the squares for a single account', async () => {
    const base = createDemoMailClient();
    const [only] = await base.listAccounts();
    expect(only).toBeDefined();
    const accounts: MailAccount[] = only === undefined ? [] : [only];
    const { items } = await base.listThreads({ view: 'inbox' });
    const { container, queryClient } = renderMobile({
      client: { ...base, listAccounts: () => Promise.resolve(accounts) },
    });
    await expectRows(items);
    await waitFor(() => {
      expect(queryClient.getQueryData(queryKeys.accounts())).toEqual(accounts);
    });
    expect(screen.queryByRole('button', { name: /^Účet/ })).toBeNull();
    expect(container.querySelector('.acc-sq')).toBeNull();
  });
});
