// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import type { Draft } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { composeStart } from '../src/features/compose/compose-start';
import { useUiStore } from '../src/state/ui-store';
import { demoClient, openThreadBySubject, press } from './features-support';
import { deliverQueuedSends, openComposer, UNDO_WINDOW_MS } from './support/composer';
import { renderApp, resetStores } from './support/render-app';

const PARKED = 'Odoslanie zrušené, správa je v Konceptoch';

const UNSAVED = /Zrušená správa nie je uložená: disk je plný/;

const REMOVE_ATTACHMENT = 'Odstrániť prílohu zmluva.pdf';

const start = async (client: MailClient = demoClient()) => {
  renderApp({ demo: () => client, undoSendMs: UNDO_WINDOW_MS });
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

const failingFirstDraft = (base: MailClient, body: string): MailClient => {
  let failed = false;
  const save = (saved: string | undefined, run: () => Promise<Draft>): Promise<Draft> => {
    if (saved !== body || failed) {
      return run();
    }
    failed = true;
    return Promise.reject(new Error('disk je plný'));
  };
  return {
    ...base,
    createDraft: (content) => save(content.body, () => base.createDraft(content)),
    updateDraft: (id, patch) => save(patch.body, () => base.updateDraft(id, patch)),
  };
};

const sendNewMessage = (text: string) => {
  const dialog = openComposer();
  change(within(dialog).getByRole('textbox', { name: 'Komu' }), 'prva@firma.sk, ');
  change(within(dialog).getByRole('textbox', { name: 'Predmet' }), 'Zmluva');
  change(bodyOf(dialog), text);
  press('Enter', { ctrlKey: true }, bodyOf(dialog));
};

describe('undoing a send', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('keeps the undone message in drafts when another composer is open', async () => {
    const client = await start();
    sendNewMessage('Prvá správa');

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

  it('saves the undone message on retry when the first save fails', async () => {
    const client = await start(failingFirstDraft(demoClient(), 'Prvá správa'));
    sendNewMessage('Prvá správa');
    const second = openComposer();
    change(bodyOf(second), 'Druhá správa');
    clickUndo();
    await screen.findByText(UNSAVED);

    clickUndo();

    await screen.findByText(PARKED);
    expect(bodyOf(second)).toHaveProperty('value', 'Druhá správa');
    expect((await client.listDrafts()).map((draft) => draft.body)).toContain('Prvá správa');
  });

  it('reopens the unsaved message once the other composer is closed', async () => {
    await start(failingFirstDraft(demoClient(), 'Prvá správa'));
    sendNewMessage('Prvá správa');
    const second = openComposer();
    clickUndo();
    await screen.findByText(UNSAVED);
    press('Escape', {}, bodyOf(second));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
    });

    clickUndo();

    const restored = await screen.findByRole('dialog', { name: 'Nová správa' });
    expect(bodyOf(restored)).toHaveProperty('value', 'Prvá správa');
  });

  it('saves the undone reply on retry when the first save fails', async () => {
    const client = await start(failingFirstDraft(demoClient(), 'Prvá odpoveď'));
    const area = await writeReply('Obed v piatok?', 'Prvá odpoveď');
    press('Enter', { ctrlKey: true }, area);
    press('r', {}, document.body);
    change(await screen.findByRole('textbox', { name: 'Odpoveď' }), 'Druhá odpoveď');
    clickUndo();
    await screen.findByText(UNSAVED);

    clickUndo();

    await screen.findByText(PARKED);
    expect(useUiStore.getState().reply?.text).toBe('Druhá odpoveď');
    expect((await client.listDrafts()).map((draft) => draft.body)).toContain('Prvá odpoveď');
  });

  describe.each([
    ['with live draft updates', (base: MailClient): MailClient => base],
    [
      'before draft updates arrive',
      (base: MailClient): MailClient => ({ ...base, subscribe: () => () => undefined }),
    ],
  ])('with an attachment, %s', (_name, withUpdates) => {
    const undoSendWithAttachment = async () => {
      const base = demoClient();
      const sent: string[][] = [];
      const client = await start(
        withUpdates({
          ...base,
          send: async (body) => {
            const draft = (await base.listDrafts()).find(
              (item) => body.source === 'draft' && item.id === body.draftId,
            );
            sent.push((draft?.attachments ?? []).map((item) => item.filename));
            return base.send(body);
          },
        }),
      );
      const dialog = openComposer();
      act(() => {
        fireEvent.paste(bodyOf(dialog), {
          clipboardData: {
            files: [new File([new Uint8Array(2048)], 'zmluva.pdf', { type: 'application/pdf' })],
            getData: () => '',
          },
        });
      });
      await within(dialog).findByRole('button', { name: REMOVE_ATTACHMENT });
      change(within(dialog).getByRole('textbox', { name: 'Komu' }), 'prva@firma.sk, ');
      change(within(dialog).getByRole('textbox', { name: 'Predmet' }), 'Zmluva');
      change(bodyOf(dialog), 'Posielam zmluvu');
      press('Enter', { ctrlKey: true }, bodyOf(dialog));
      clickUndo();
      const restored = await screen.findByRole('dialog', { name: 'Nová správa' });
      return { client, restored, sent };
    };

    const resend = async (dialog: HTMLElement, sent: string[][]) => {
      press('Enter', { ctrlKey: true }, bodyOf(dialog));
      await deliverQueuedSends();
      expect(sent).toHaveLength(1);
    };

    it('shows and resends the attachment after undo', async () => {
      const { restored, sent } = await undoSendWithAttachment();
      expect(bodyOf(restored)).toHaveProperty('value', 'Posielam zmluvu');
      expect(within(restored).getByText('zmluva.pdf')).toBeDefined();

      await resend(restored, sent);

      expect(sent).toEqual([['zmluva.pdf']]);
    });

    it('does not resend an attachment that was removed after undo', async () => {
      const { client, restored, sent } = await undoSendWithAttachment();
      act(() => {
        fireEvent.click(within(restored).getByRole('button', { name: REMOVE_ATTACHMENT }));
      });
      await waitFor(async () => {
        const saved = (await client.listDrafts()).flatMap((draft) => draft.attachments);
        expect(saved.map((item) => item.filename)).not.toContain('zmluva.pdf');
      });
      await act(() => Promise.resolve());

      await resend(restored, sent);

      expect(sent).toEqual([[]]);
    });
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
