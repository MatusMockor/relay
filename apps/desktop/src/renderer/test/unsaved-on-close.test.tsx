// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { demoClient, openThreadBySubject, press } from './features-support';
import { deliverQueuedSends, openComposer, UNDO_WINDOW_MS } from './support/composer';
import { renderApp, resetStores } from './support/render-app';

const start = async (): Promise<MailClient> => {
  const client = demoClient();
  renderApp({ demo: () => client, undoSendMs: UNDO_WINDOW_MS });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  return client;
};

const change = (element: HTMLElement, value: string) => {
  act(() => {
    fireEvent.change(element, { target: { value } });
  });
};

const closeWindow = () => {
  act(() => {
    window.dispatchEvent(new Event('beforeunload'));
  });
};

const writeMessage = (text: string): HTMLElement => {
  const dialog = openComposer();
  change(within(dialog).getByRole('textbox', { name: 'Komu' }), 'prva@firma.sk, ');
  change(within(dialog).getByRole('textbox', { name: 'Predmet' }), 'Zmluva');
  const body = within(dialog).getByRole('textbox', { name: 'Text správy' });
  change(body, text);
  return body;
};

const writeReply = async (text: string): Promise<HTMLElement> => {
  await openThreadBySubject('Obed v piatok?');
  press('r', {}, document.body);
  const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
  change(area, text);
  return area;
};

const draftsWith = async (client: MailClient, text: string): Promise<number> =>
  (await client.listDrafts()).filter((draft) => draft.body.includes(text)).length;

const sentWith = async (client: MailClient, subject: string): Promise<number> =>
  (await client.listThreads({ view: 'sent' })).items.filter((thread) => thread.subject === subject)
    .length;

describe('closing the window with unsent mail', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('keeps a message that is still being written', async () => {
    const client = await start();
    writeMessage('Rozpísaný mail');
    closeWindow();

    await waitFor(async () => {
      expect(await draftsWith(client, 'Rozpísaný mail')).toBe(1);
    });
  });

  it('keeps a reply that is still being written', async () => {
    const client = await start();
    await writeReply('Rozpísaná odpoveď');
    closeWindow();

    await waitFor(async () => {
      expect(await draftsWith(client, 'Rozpísaná odpoveď')).toBe(1);
    });
  });

  it('keeps a message waiting for its send in the drafts without sending it', async () => {
    const client = await start();
    const before = await sentWith(client, 'Zmluva');
    press('Enter', { ctrlKey: true }, writeMessage('Čaká na odoslanie'));
    closeWindow();

    await waitFor(async () => {
      expect(await draftsWith(client, 'Čaká na odoslanie')).toBe(1);
    });
    expect(await sentWith(client, 'Zmluva')).toBe(before);
  });

  it('keeps a reply waiting for its send in the drafts', async () => {
    const client = await start();
    press('Enter', { ctrlKey: true }, await writeReply('Odpoveď čaká'));
    closeWindow();

    await waitFor(async () => {
      expect(await draftsWith(client, 'Odpoveď čaká')).toBe(1);
    });
  });

  it('leaves no draft of a message that was already sent', async () => {
    const client = await start();
    press('Enter', { ctrlKey: true }, writeMessage('Už odoslané'));
    await deliverQueuedSends();
    closeWindow();

    expect(await draftsWith(client, 'Už odoslané')).toBe(0);
  });
});
