// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setUi } from '../src/state/ui-store';
import { demoClient, gate } from './features-support';
import { renderApp, resetStores } from './support/render-app';

const openSheet = async (client: MailClient) => {
  renderApp({ demo: () => client });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  act(() => {
    setUi({ overlay: { kind: 'settings', section: 'notifications', adding: false } });
  });
  return within(screen.getByRole('region', { name: 'Výnimky' }));
};

const select = (element: HTMLElement, value: string) => {
  act(() => {
    fireEvent.change(element, { target: { value } });
  });
};

const toastText = () =>
  screen
    .getAllByRole('status')
    .map((element) => element.textContent)
    .join(' ');

describe('notification exceptions', () => {
  let client: MailClient;

  beforeEach(() => {
    resetStores();
    client = demoClient();
  });
  afterEach(() => {
    resetStores();
  });

  it('shows the hint and the empty state', async () => {
    const group = await openSheet(client);
    expect(
      group.getByText(
        'Pošta, ktorá sedí na pravidlo nižšie, sa riadi ním namiesto hlavného režimu.',
      ),
    ).toBeTruthy();
    expect(await group.findByText(/Zatiaľ nemáš žiadne výnimky/)).toBeTruthy();
  });

  it('rejects an invalid sender and adds a valid one in lower case', async () => {
    const group = await openSheet(client);
    select(group.getByRole('combobox', { name: 'Druh výnimky' }), 'sender');
    const email = group.getByRole('textbox', { name: 'E-mail odosielateľa' });
    select(email, 'nie-je-email');
    act(() => {
      fireEvent.click(group.getByRole('button', { name: 'Pridať' }));
    });
    expect(toastText()).toContain('Zadaj platný e-mail odosielateľa');

    select(email, 'Alerts@Sentry.io');
    select(group.getByRole('combobox', { name: 'Režim výnimky' }), 'always');
    act(() => {
      fireEvent.click(group.getByRole('button', { name: 'Pridať' }));
    });

    const row = await group.findByRole('listitem', { name: 'Výnimka alerts@sentry.io' });
    expect(within(row).getByText('Odosielateľ')).toBeTruthy();
    expect(within(row).getByRole('radio', { name: 'Vždy' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    await waitFor(async () => {
      expect((await client.getSettings()).notificationExceptions).toEqual([
        {
          id: 'sender:alerts@sentry.io',
          target: { kind: 'sender', email: 'alerts@sentry.io' },
          mode: 'always',
        },
      ]);
    });
  });

  it('adds a folder with its account, changes its mode and removes it', async () => {
    const group = await openSheet(client);
    select(group.getByRole('combobox', { name: 'Priečinok' }), demoIds.label('jira'));
    act(() => {
      fireEvent.click(group.getByRole('button', { name: 'Pridať' }));
    });
    const row = await group.findByRole('listitem', { name: 'Výnimka Jira' });
    expect(within(row).getByText('Priečinok - eFabrica')).toBeTruthy();

    act(() => {
      fireEvent.click(within(row).getByRole('radio', { name: 'Súhrn' }));
    });
    await waitFor(async () => {
      expect((await client.getSettings()).notificationExceptions[0]?.mode).toBe('digest');
    });

    act(() => {
      fireEvent.click(within(row).getByRole('button', { name: 'Odstrániť výnimku Jira' }));
    });
    expect(await group.findByText(/Zatiaľ nemáš žiadne výnimky/)).toBeTruthy();
    await waitFor(async () => {
      expect((await client.getSettings()).notificationExceptions).toEqual([]);
    });
  });

  it('adds a split exception', async () => {
    const [split] = await client.listSplits();
    expect(split).toBeDefined();
    if (split === undefined) {
      return;
    }
    const group = await openSheet(client);
    select(group.getByRole('combobox', { name: 'Druh výnimky' }), 'split');
    select(group.getByRole('combobox', { name: 'Split' }), split.id);
    act(() => {
      fireEvent.click(group.getByRole('button', { name: 'Pridať' }));
    });
    const row = await group.findByRole('listitem', { name: `Výnimka ${split.name}` });
    expect(within(row).getByText('Split')).toBeTruthy();
    expect(within(row).getByRole('radio', { name: 'Nikdy' }).getAttribute('aria-checked')).toBe(
      'true',
    );
  });

  it('keeps the typed sender until the save succeeds', async () => {
    const base = client;
    const save = gate();
    client = {
      ...base,
      updateSettings: async (patch) => {
        await save.wait();
        return base.updateSettings(patch);
      },
    };
    const group = await openSheet(client);
    select(group.getByRole('combobox', { name: 'Druh výnimky' }), 'sender');
    const email = group.getByRole('textbox', { name: 'E-mail odosielateľa' });
    select(email, 'alerts@sentry.io');
    act(() => {
      fireEvent.click(group.getByRole('button', { name: 'Pridať' }));
    });
    expect((email as HTMLInputElement).value).toBe('alerts@sentry.io');

    await act(async () => {
      save.open();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect((email as HTMLInputElement).value).toBe('');
    });
  });

  it('keeps the typed sender when the save fails', async () => {
    client = {
      ...client,
      updateSettings: () => Promise.reject(new Error('Server neodpovedá')),
    };
    const group = await openSheet(client);
    select(group.getByRole('combobox', { name: 'Druh výnimky' }), 'sender');
    const email = group.getByRole('textbox', { name: 'E-mail odosielateľa' });
    select(email, 'alerts@sentry.io');
    act(() => {
      fireEvent.click(group.getByRole('button', { name: 'Pridať' }));
    });

    await waitFor(() => {
      expect(toastText()).toContain('Server neodpovedá');
    });
    expect((email as HTMLInputElement).value).toBe('alerts@sentry.io');
  });

  it('clears the folder choice when the folder disappears', async () => {
    const group = await openSheet(client);
    const picker = group.getByRole<HTMLSelectElement>('combobox', { name: 'Priečinok' });
    select(picker, demoIds.label('jira'));
    expect(picker.value).toBe(demoIds.label('jira'));

    await act(async () => {
      await client.deleteLabel(demoIds.label('jira'));
    });

    await waitFor(() => {
      expect(picker.value).toBe('');
    });
  });
});
