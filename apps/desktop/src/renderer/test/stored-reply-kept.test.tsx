// @vitest-environment jsdom
import { createDemoMailClient, demoIds, type DemoState } from '@relay/client/demo';
import { AttachmentIdSchema, type Draft } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../src/state/ui-store';
import { openThreadBySubject, press, settle } from './features-support';
import { renderApp, resetStores } from './support/render-app';
import { REVIEW, typeReply } from './support/review-mail';
import { change, LUNCH, lunchDraft, replyField, seeded, start } from './support/stored-reply';

const LUNCH_DRAFT = demoIds.draft('lunch');
const OWN_SUBJECT = 'Vlastný predmet';

const lunchThreadDefaults = (state: DemoState): Partial<Draft> => {
  const last = state.threads.get(LUNCH)?.messages.at(-1);
  return { to: last?.from ? [last.from] : [], subject: `Re: ${last?.subject ?? ''}` };
};

const patchStored = (state: DemoState, patch: Partial<Draft>): void => {
  state.drafts = state.drafts.map((draft) =>
    draft.id === LUNCH_DRAFT ? { ...draft, ...patch } : draft,
  );
};

const openReply = async (): Promise<HTMLTextAreaElement> => {
  await openThreadBySubject('Obed v piatok?');
  press('r', {}, document.body);
  return replyField();
};

const escape = async (): Promise<void> => {
  press('Escape', {}, await replyField());
  await settle();
  expect(useUiStore.getState().reply).toBeNull();
};

describe('a stored reply that is closed without text', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('stays when it was only opened and closed', async () => {
    const state = seeded({ subject: OWN_SUBJECT, body: '' });
    const stored = lunchDraft(state);
    await start(state);
    await openReply();
    await escape();
    expect(lunchDraft(state)).toEqual(stored);
  });

  it('stays when it was written as a reply to everyone and opened again', async () => {
    const client = createDemoMailClient({ aiStepMs: 0 });
    renderApp({ demo: () => client });
    await openThreadBySubject(REVIEW);
    press('R', { shiftKey: true }, document.body);
    const dialog = await screen.findByRole('dialog', { name: 'Nová správa' });
    change(within(dialog).getByRole('textbox', { name: 'Predmet' }), OWN_SUBJECT);
    const subjects = async () => (await client.listDrafts()).map(({ subject }) => subject);
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Zavrieť a uložiť' }));
    });
    await waitFor(async () => {
      expect(await subjects()).toContain(OWN_SUBJECT);
    });
    await waitFor(() => {
      expect(useUiStore.getState().overlay).toBeNull();
    });
    press('r', {}, document.body);
    await escape();
    expect(await subjects()).toContain(OWN_SUBJECT);
  });

  it.each([
    ['its own subject', { subject: OWN_SUBJECT }],
    ['another recipient', { to: [{ name: null, email: 'iny.adresat@firma.sk' }] }],
  ])('stays without text when it was erased but has %s', async (_name, own) => {
    const state = seeded();
    patchStored(state, { ...lunchThreadDefaults(state), ...own });
    await start(state);
    change(await openReply(), '');
    await escape();
    expect(lunchDraft(state)).toMatchObject({ ...own, body: '' });
  });

  it('stays without text when it was erased but got an attachment meanwhile', async () => {
    const state = seeded();
    patchStored(state, lunchThreadDefaults(state));
    await start(state);
    change(await openReply(), '');
    const attachment = {
      id: AttachmentIdSchema.parse('att-zmluva'),
      filename: 'zmluva.pdf',
      contentType: 'application/pdf',
      size: 10,
    };
    patchStored(state, { attachments: [attachment] });
    await escape();
    expect(lunchDraft(state)).toMatchObject({ attachments: [attachment], body: '' });
  });

  it('is deleted when its owner erased the text and nothing else was set', async () => {
    const state = seeded();
    patchStored(state, lunchThreadDefaults(state));
    await start(state);
    change(await openReply(), '');
    await escape();
    expect(state.drafts.map(({ id }) => id)).not.toContain(LUNCH_DRAFT);
  });

  it('keeps the text when the AI returns nothing', async () => {
    const client = createDemoMailClient({
      aiRunner: (_request, listener) => {
        queueMicrotask(() => {
          listener({ type: 'completed', output: { kind: 'rewrite', text: '' } });
        });
        return () => undefined;
      },
    });
    renderApp({ demo: () => client });
    await openThreadBySubject(REVIEW);
    await typeReply();
    const { value } = await replyField();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Upraviť s AI' }));
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'kratšie' }));
    });
    await settle();
    expect((await replyField()).value).toBe(value);
  });
});
