// @vitest-environment jsdom
import { MailClientError } from '@relay/client';
import { demoIds, type DemoState } from '@relay/client/demo';
import { AttachmentIdSchema } from '@relay/shared';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AUTOSAVE_DELAY_MS } from '../src/features/compose/use-compose-draft';
import { useUiStore } from '../src/state/ui-store';
import { openThreadBySubject, press, settle } from './features-support';
import { closeWindow } from './support/app-window';
import { deliverQueuedSends } from './support/composer';
import { resetStores } from './support/render-app';
import { bodies, change, openFromDrafts, replyField, seeded, start } from './support/stored-reply';

const LUNCH = demoIds.draft('lunch');
const NEWER = 'Novší text z iného zariadenia';
const COPIED = { name: null, email: 'kopia@firma.sk' };

const changeElsewhere = (state: DemoState, body = NEWER) => {
  state.drafts = state.drafts.map((draft) =>
    draft.id === LUNCH ? { ...draft, body, updatedAt: new Date().toISOString() } : draft,
  );
};

const lunchBody = (state: DemoState) => state.drafts.find(({ id }) => id === LUNCH)?.body;

const openReply = async () => {
  await openThreadBySubject('Obed v piatok?');
  press('r', {}, document.body);
  return replyField();
};

const openComposed = async () => {
  await openFromDrafts('Obed v piatok?');
  const dialog = await screen.findByRole('dialog', { name: 'Nová správa' });
  return within(dialog).getByRole('textbox', { name: 'Text správy' });
};

const withCopy = (state: DemoState): DemoState => {
  state.drafts = state.drafts.map((draft) =>
    draft.id === LUNCH ? { ...draft, cc: [COPIED] } : draft,
  );
  return state;
};

const closing = async () => {
  closeWindow();
  await settle();
};

const escaping = async () => {
  press('Escape', {}, document.activeElement ?? document.body);
  await settle();
};

const EDITORS = [
  ['a reply', openReply, () => seeded()],
  ['a composer', openComposed, () => withCopy(seeded())],
] as const;

const LEAVING = [
  ['the window closes', closing],
  ['it is left with Escape', escaping],
] as const;

const CASES = EDITORS.flatMap(([editor, open, prepare]) =>
  LEAVING.map(([way, leave]) => ({ editor, open, prepare, way, leave })),
);

describe('an editor and a draft changed on another device', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it.each(CASES)(
    'leaves the newer draft alone when $editor was only opened and $way',
    async ({ open, prepare, leave }) => {
      const state = prepare();
      let writes = 0;
      await start(state, {
        draftWrites: () => {
          writes += 1;
          return Promise.resolve();
        },
      });
      await open();
      changeElsewhere(state);
      const count = state.drafts.length;
      await leave();

      expect(lunchBody(state)).toBe(NEWER);
      expect(state.drafts).toHaveLength(count);
      expect(writes).toBe(0);
    },
  );

  it.each(CASES)('keeps both texts when $editor was changed and $way', async (one) => {
    const state = one.prepare();
    await start(state);
    const field = await one.open();
    change(field, 'Môj text');
    changeElsewhere(state);
    await one.leave();

    await waitFor(() => {
      expect(bodies(state)).toContain('Môj text');
    });
    expect(lunchBody(state)).toBe(NEWER);
  });

  it('keeps one draft while nobody else changes it', async () => {
    const state = seeded();
    await start(state);
    const count = state.drafts.length;
    change(await openReply(), 'Prvá zmena');
    await closing();
    change(await replyField(), 'Druhá zmena');
    await closing();
    await escaping();

    expect(lunchBody(state)).toBe('Druhá zmena');
    expect(state.drafts).toHaveLength(count);
  });

  it('does not let the autosave overwrite the newer draft', async () => {
    const state = withCopy(seeded());
    await start(state);
    const field = await openComposed();
    changeElsewhere(state);
    change(field, 'Môj text');
    await settle(AUTOSAVE_DELAY_MS + 200);
    expect(bodies(state)).toEqual(expect.arrayContaining([NEWER, 'Môj text']));
  });

  it('does not delete the newer draft when the text was erased', async () => {
    const state = seeded();
    await start(state);
    change(await openReply(), '');
    changeElsewhere(state);
    await escaping();
    expect(lunchBody(state)).toBe(NEWER);
  });

  it('keeps the text when the draft is gone', async () => {
    const state = seeded();
    await start(state);
    change(await openReply(), 'Môj text');
    state.drafts = state.drafts.filter(({ id }) => id !== LUNCH);
    await escaping();
    expect(bodies(state)).toContain('Môj text');
  });

  it('does not send without the attachments that stayed in the other draft', async () => {
    const state = withCopy(seeded());
    const attachment = {
      id: AttachmentIdSchema.parse('att-zmluva'),
      filename: 'zmluva.pdf',
      contentType: 'application/pdf',
      size: 10,
    };
    state.drafts = state.drafts.map((draft) => ({ ...draft, attachments: [attachment] }));
    const sent: string[] = [];
    await start(state, {
      outbox: ({ source }) => {
        sent.push(source);
        return Promise.reject(new MailClientError({ code: 'internal', message: 'nečakané' }));
      },
    });
    const field = await openComposed();
    changeElsewhere(state);
    change(field, 'Môj text');
    await closing();
    press('Enter', { ctrlKey: true }, field);
    await deliverQueuedSends();
    expect(sent).toEqual([]);
    expect(screen.getByText(/Prílohy ostali v pôvodnom koncepte/)).toBeDefined();
    expect(lunchBody(state)).toBe(NEWER);
  });
});

describe('two saves of one reply', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('does not bring back the older text when only the older save fails', async () => {
    const state = seeded();
    const answers: ((fail: boolean) => void)[] = [];
    await start(state, {
      draftWrites: () =>
        new Promise((resolve, reject) => {
          answers.push((fail) => {
            if (fail) {
              reject(new Error('server neodpovedá'));
              return;
            }
            resolve();
          });
        }),
    });
    change(await openReply(), 'Staršia verzia');
    await escaping();
    press('r', {}, document.body);
    change(await replyField(), 'Novšia verzia');
    await escaping();

    answers[0]?.(true);
    await waitFor(() => {
      expect(answers).toHaveLength(2);
    });
    await settle();
    expect(screen.queryByRole('textbox', { name: 'Odpoveď' })).toBeNull();
    press('r', {}, document.body);
    expect((await replyField()).value).toBe('Novšia verzia');

    answers[1]?.(false);
    await settle();
    expect(lunchBody(state)).toBe('Novšia verzia');
  });

  it('does not open the older text while the newer one is being sent', async () => {
    const state = seeded();
    const failures: (() => void)[] = [];
    await start(state, {
      draftWrites: () =>
        new Promise((_resolve, reject) => {
          failures.push(() => {
            reject(new Error('server neodpovedá'));
          });
        }),
    });
    change(await openReply(), 'Staršia verzia');
    await escaping();
    press('r', {}, document.body);
    const field = await replyField();
    change(field, 'Novšia verzia');
    press('Enter', { ctrlKey: true }, field);
    await waitFor(() => {
      expect(failures).toHaveLength(1);
    });
    failures[0]?.();
    await settle();
    expect(useUiStore.getState().reply).toBeNull();
  });
});
