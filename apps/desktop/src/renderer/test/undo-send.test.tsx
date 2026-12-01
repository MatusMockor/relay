// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { composeStart } from '../src/features/compose/compose-start';
import { useUiStore } from '../src/state/ui-store';
import { demoClient, openThreadBySubject, press } from './features-support';
import { openComposer } from './support/composer';
import { renderApp, resetStores } from './support/render-app';

const PARKED = 'Odoslanie zrušené, správa je v Konceptoch';

const start = async () => {
  const client = demoClient();
  renderApp({ demo: () => client, undoSendMs: 2_000 });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  return client;
};

const change = (element: HTMLElement, value: string) => {
  act(() => {
    fireEvent.change(element, { target: { value } });
  });
};

const bodyOf = (dialog: HTMLElement) =>
  within(dialog).getByRole('textbox', { name: 'Text správy' });

const clickUndo = () => {
  act(() => {
    fireEvent.click(screen.getByRole('button', { name: /^Späť Z/ }));
  });
};

const writeReply = async (subject: string, text: string) => {
  await openThreadBySubject(subject);
  press('r', {}, document.body);
  const area = await screen.findByRole('textbox', { name: 'Odpoveď' });
  change(area, text);
  return area;
};

describe('undoing a send', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('keeps the undone message in drafts when another composer is open', async () => {
    const client = await start();
    const first = openComposer();
    change(within(first).getByRole('textbox', { name: 'Komu' }), 'prva@firma.sk, ');
    change(bodyOf(first), 'Prvá správa');
    press('Enter', { ctrlKey: true }, bodyOf(first));
    press('Enter');

    const second = openComposer();
    change(bodyOf(second), 'Druhá správa');
    clickUndo();

    await waitFor(() => {
      expect(screen.getByText(PARKED)).toBeDefined();
    });
    expect(bodyOf(second)).toHaveProperty('value', 'Druhá správa');
    expect((await client.listDrafts()).map((draft) => draft.body)).toContain('Prvá správa');
  });

  it('keeps the undone reply in drafts when another reply is open', async () => {
    const client = await start();
    const area = await writeReply('Obed v piatok?', 'Prvá odpoveď');
    press('Enter', { ctrlKey: true }, area);
    press('Enter');

    const threadId = useUiStore.getState().openThreadId;
    expect(threadId).not.toBeNull();
    press('r', {}, document.body);
    change(await screen.findByRole('textbox', { name: 'Odpoveď' }), 'Druhá odpoveď');
    clickUndo();

    await waitFor(() => {
      expect(screen.getByText(PARKED)).toBeDefined();
    });
    expect(useUiStore.getState().reply?.text).toBe('Druhá odpoveď');
    expect(useUiStore.getState().openThreadId).toBe(threadId);
    expect((await client.listDrafts()).map((draft) => draft.body)).toContain('Prvá odpoveď');
  });

  it('restores the recipients that were sent, not the older saved draft', async () => {
    const client = demoClient();
    const [account] = await client.listAccounts();
    const address = (email: string) => ({ name: null, email });
    const draft = await client.createDraft({
      accountId: account?.id ?? ('' as never),
      to: [address('ostava@firma.sk'), address('odstraneny@firma.sk')],
      cc: [address('kopia@firma.sk')],
      bcc: [address('skryta@firma.sk')],
      subject: '',
      body: 'Text',
      inReplyToThreadId: null,
      inReplyToMessageId: null,
      attachments: [],
    });
    const restored = composeStart(
      { draftId: draft.id, to: [address('ostava@firma.sk')], cc: [], bcc: [] },
      draft,
    );
    const emails = (entries: typeof restored.recipients.to) =>
      entries.map((entry) => entry.address.email);
    expect(emails(restored.recipients.to)).toEqual(['ostava@firma.sk']);
    expect(emails(restored.recipients.cc)).toEqual([]);
    expect(emails(restored.recipients.bcc)).toEqual([]);
  });
});
