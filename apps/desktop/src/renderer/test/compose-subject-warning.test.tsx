// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { press } from './features-support';
import { deliverQueuedSends, openComposer } from './support/composer';
import { renderApp, resetStores } from './support/render-app';

const WARNING = 'Správa nemá predmet.';

const field = (dialog: HTMLElement, name: string) => within(dialog).getByRole('textbox', { name });

const type = (dialog: HTMLElement, name: string, value: string) => {
  act(() => {
    fireEvent.change(field(dialog, name), { target: { value } });
  });
};

const click = (dialog: HTMLElement, name: string | RegExp) => {
  act(() => {
    fireEvent.click(within(dialog).getByRole('button', { name }));
  });
};

const start = async (recipient = 'ondrej@example.sk') => {
  const client = createDemoMailClient();
  renderApp({ demo: () => client });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  const before = await sentIds(client);
  const dialog = openComposer();
  type(dialog, 'Komu', recipient === '' ? '' : `${recipient}, `);
  type(dialog, 'Text správy', 'Ahoj Ondro');
  return { client, dialog, before };
};

const sentIds = async (client: MailClient) =>
  (await client.listThreads({ view: 'sent' })).items.map((item) => item.id);

const scheduledSubjects = async (client: MailClient, before: readonly string[]) => {
  const drafts = await client.listDrafts();
  return (await client.listScheduled())
    .filter((item) => !before.includes(item.id))
    .map((item) => drafts.find((draft) => draft.id === item.draftId)?.subject);
};

const sendKeys = (dialog: HTMLElement) => {
  press('Enter', { ctrlKey: true }, field(dialog, 'Text správy'));
};

const warning = (dialog: HTMLElement) => within(dialog).queryByRole('alert');

const expectNothingSent = async (client: MailClient, before: readonly string[]) => {
  await deliverQueuedSends();
  expect(await sentIds(client)).toEqual(before);
};

const expectSentWithoutSubject = async (client: MailClient, before: readonly string[]) => {
  expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('Odosiela sa ondrej@example.sk');
  await deliverQueuedSends();
  const sent = await client.listThreads({ view: 'sent' });
  const added = sent.items.filter((item) => !before.includes(item.id));
  expect(added.map((item) => item.subject)).toEqual(['']);
};

describe('sending without a subject', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('warns above the footer instead of sending', async () => {
    const { client, dialog, before } = await start();

    sendKeys(dialog);

    expect(warning(dialog)?.textContent).toContain(WARNING);
    expect(warning(dialog)?.textContent).toBe(WARNING);
    expect(warning(dialog)?.closest('.subj-warn')?.nextElementSibling?.classList).toContain(
      'cmp-f',
    );
    expect(
      within(dialog)
        .getByRole('button', { name: 'Doplniť predmet' })
        .getAttribute('aria-keyshortcuts'),
    ).toBe('Escape');
    expect(
      within(dialog)
        .getByRole('button', { name: 'Odoslať bez predmetu' })
        .getAttribute('aria-keyshortcuts'),
    ).toMatch(/^(Meta|Control)\+Enter$/);
    expect(screen.getByRole('dialog', { name: 'Nová správa' })).toBe(dialog);
    await expectNothingSent(client, before);
  });

  it('sends with an empty subject after the confirm button', async () => {
    const { client, dialog, before } = await start();
    click(dialog, /^Odoslať$/);

    click(dialog, 'Odoslať bez predmetu');

    await expectSentWithoutSubject(client, before);
  });

  it('sends with an empty subject on a second Mod+Enter', async () => {
    const { client, dialog, before } = await start();
    sendKeys(dialog);

    sendKeys(dialog);

    await expectSentWithoutSubject(client, before);
  });

  it('ignores a held Mod+Enter and confirms only on a new press', async () => {
    const { client, dialog, before } = await start();
    sendKeys(dialog);

    press('Enter', { ctrlKey: true, repeat: true }, field(dialog, 'Text správy'));

    expect(warning(dialog)?.textContent).toBe(WARNING);
    await expectNothingSent(client, before);
    sendKeys(dialog);
    await expectSentWithoutSubject(client, before);
  });

  it('goes back to the subject on Esc and keeps the sheet open', async () => {
    const { client, dialog, before } = await start();
    sendKeys(dialog);

    press('Escape');

    expect(warning(dialog)).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Nová správa' })).toBe(dialog);
    expect(document.activeElement).toBe(field(dialog, 'Predmet'));
    await expectNothingSent(client, before);
  });

  it('goes back to the subject from the button', async () => {
    const { client, dialog, before } = await start();
    sendKeys(dialog);

    click(dialog, 'Doplniť predmet');

    expect(warning(dialog)).toBeNull();
    expect(document.activeElement).toBe(field(dialog, 'Predmet'));
    await expectNothingSent(client, before);
  });

  it('hides the warning once a subject is typed and then sends it', async () => {
    const { client, dialog } = await start();
    sendKeys(dialog);

    type(dialog, 'Predmet', 'Výlet');

    expect(warning(dialog)).toBeNull();
    sendKeys(dialog);
    expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
    await deliverQueuedSends();
    const sent = await client.listThreads({ view: 'sent' });
    expect(sent.items.map((item) => item.subject)).toContain('Výlet');
  });

  it('still blocks a message without a recipient with a toast', async () => {
    const { client, dialog, before } = await start('');

    sendKeys(dialog);

    expect(screen.getByRole('status').textContent).toContain('Doplň, komu správu posielaš');
    expect(warning(dialog)).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Nová správa' })).toBe(dialog);
    await expectNothingSent(client, before);
  });

  it('warns before a scheduled send and then continues to the picker', async () => {
    const { client, dialog } = await start();
    const scheduledBefore = (await client.listScheduled()).map((item) => item.id);
    press('Enter', { ctrlKey: true, shiftKey: true }, field(dialog, 'Text správy'));
    expect(warning(dialog)?.textContent).toContain(WARNING);
    expect(screen.queryByRole('dialog', { name: 'Naplánovať odoslanie' })).toBeNull();

    click(dialog, 'Odoslať bez predmetu');

    const picker = screen.getByRole('dialog', { name: 'Naplánovať odoslanie' });
    const preset = within(picker).getAllByRole('button')[0];
    expect(preset).toBeDefined();
    act(() => {
      fireEvent.click(preset ?? document.body);
    });
    expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
    await waitFor(async () => {
      expect(await scheduledSubjects(client, scheduledBefore)).toEqual(['']);
    });
  });

  it('asks again after the confirmed picker was closed without a time', async () => {
    const { client, dialog, before } = await start();
    press('Enter', { ctrlKey: true, shiftKey: true }, field(dialog, 'Text správy'));
    click(dialog, 'Odoslať bez predmetu');
    expect(screen.getByRole('dialog', { name: 'Naplánovať odoslanie' })).toBeDefined();

    press('Escape');
    expect(screen.queryByRole('dialog', { name: 'Naplánovať odoslanie' })).toBeNull();
    sendKeys(dialog);

    expect(warning(dialog)?.textContent).toBe(WARNING);
    expect(screen.getByRole('dialog', { name: 'Nová správa' })).toBe(dialog);
    await expectNothingSent(client, before);
  });

  it('forgets the confirmation when the message no longer passes the checks', async () => {
    const { client, dialog, before } = await start();
    sendKeys(dialog);
    click(dialog, /^Odstrániť príjemcu/);

    click(dialog, 'Odoslať bez predmetu');

    expect(screen.getByRole('status').textContent).toContain('Doplň, komu správu posielaš');
    expect(warning(dialog)).toBeNull();
    type(dialog, 'Komu', 'ondrej@example.sk, ');
    sendKeys(dialog);
    expect(warning(dialog)?.textContent).toBe(WARNING);
    await expectNothingSent(client, before);
  });

  it('warns when the subject was cleared after opening the picker', async () => {
    const { client, dialog, before } = await start();
    const scheduledBefore = (await client.listScheduled()).map((item) => item.id);
    type(dialog, 'Predmet', 'Porada');
    click(dialog, /Naplánovať odoslanie/);
    const picker = screen.getByRole('dialog', { name: 'Naplánovať odoslanie' });
    const preset = within(picker).getAllByRole('button')[0];
    type(dialog, 'Predmet', '');

    act(() => {
      fireEvent.click(preset ?? document.body);
    });

    expect(warning(dialog)?.textContent).toContain(WARNING);
    expect(screen.getByRole('dialog', { name: 'Nová správa' })).toBe(dialog);
    expect(await scheduledSubjects(client, scheduledBefore)).toEqual([]);
    await expectNothingSent(client, before);
  });
});
