// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import type { NotificationException } from '@relay/shared';
import { act, fireEvent, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { demoClient, gate } from './features-support';
import { changeValue, openExceptions } from './support/notification-exceptions';
import { resetStores } from './support/render-app';

const vip: NotificationException = {
  id: 'sender:sef@firma.sk',
  target: { kind: 'sender', email: 'sef@firma.sk' },
  mode: 'always',
};

const disabled = (element: HTMLElement): boolean => (element as HTMLButtonElement).disabled;

const heldSaves = (base: MailClient) => {
  const saves = new Map<number, ReturnType<typeof gate>>();
  const saveAt = (index: number) => {
    const known = saves.get(index) ?? gate();
    saves.set(index, known);
    return known;
  };
  let count = 0;
  const client: MailClient = {
    ...base,
    updateSettings: async (patch) => {
      const save = saveAt(count);
      count += 1;
      await save.wait();
      return base.updateSettings(patch);
    },
  };
  return {
    client,
    release: (index: number) => {
      saveAt(index).open();
    },
  };
};

describe('saving notification exceptions', () => {
  let base: MailClient;

  beforeEach(() => {
    resetStores();
    base = demoClient();
  });
  afterEach(() => {
    resetStores();
  });

  it('keeps a newer draft typed while the previous one was saving', async () => {
    const held = heldSaves(base);
    const group = await openExceptions(held.client);
    changeValue(group.getByRole('combobox', { name: 'Druh výnimky' }), 'sender');
    const email = group.getByRole<HTMLInputElement>('textbox', { name: 'E-mail odosielateľa' });
    changeValue(email, 'alerts@sentry.io');
    act(() => {
      fireEvent.click(group.getByRole('button', { name: 'Pridať' }));
    });
    changeValue(email, 'noreply@github.com');

    await act(async () => {
      held.release(0);
      await Promise.resolve();
    });
    await group.findByRole('listitem', { name: 'Výnimka alerts@sentry.io' });
    expect(email.value).toBe('noreply@github.com');
  });

  it('keeps the form disabled until settings load and does not wipe stored exceptions', async () => {
    await base.updateSettings({ notificationExceptions: [vip] });
    const load = gate();
    const client: MailClient = {
      ...base,
      getSettings: async () => {
        await load.wait();
        return base.getSettings();
      },
    };
    const group = await openExceptions(client);
    const add = group.getByRole('button', { name: 'Pridať' });
    expect(disabled(add)).toBe(true);
    expect(disabled(group.getByRole('combobox', { name: 'Druh výnimky' }))).toBe(true);
    act(() => {
      fireEvent.click(add);
    });

    await act(async () => {
      load.open();
      await Promise.resolve();
    });
    await group.findByRole('listitem', { name: 'Výnimka sef@firma.sk' });
    expect(disabled(add)).toBe(false);
    expect((await base.getSettings()).notificationExceptions).toEqual([vip]);
  });

  it('locks exception changes while one is saving and keeps both changes', async () => {
    await base.updateSettings({ notificationExceptions: [vip] });
    const held = heldSaves(base);
    const group = await openExceptions(held.client);
    const row = await group.findByRole('listitem', { name: 'Výnimka sef@firma.sk' });
    act(() => {
      fireEvent.click(within(row).getByRole('radio', { name: 'Súhrn' }));
    });

    await waitFor(() => {
      expect(disabled(group.getByRole('button', { name: 'Pridať' }))).toBe(true);
    });
    expect(
      disabled(within(row).getByRole('button', { name: 'Odstrániť výnimku sef@firma.sk' })),
    ).toBe(true);
    expect(disabled(within(row).getByRole('radio', { name: 'Nikdy' }))).toBe(true);

    await act(async () => {
      held.release(0);
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(disabled(group.getByRole('button', { name: 'Pridať' }))).toBe(false);
    });
    changeValue(group.getByRole('combobox', { name: 'Priečinok' }), demoIds.label('jira'));
    act(() => {
      fireEvent.click(group.getByRole('button', { name: 'Pridať' }));
    });
    await act(async () => {
      held.release(1);
      await Promise.resolve();
    });

    await waitFor(async () => {
      expect((await base.getSettings()).notificationExceptions.map((item) => item.id)).toEqual([
        vip.id,
        `folder:${demoIds.label('jira')}`,
      ]);
    });
    expect((await base.getSettings()).notificationExceptions[0]?.mode).toBe('digest');
  });
});
