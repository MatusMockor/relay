// @vitest-environment jsdom
import { demoIds, type DemoState } from '@relay/client/demo';
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AUTOSAVE_DELAY_MS } from '../src/features/compose/use-compose-draft';
import { openThreadBySubject, press, settle } from './features-support';
import { closeWindow } from './support/app-window';
import { resetStores } from './support/render-app';
import { change, openFromDrafts, replyField, seeded, start } from './support/stored-reply';

const LUNCH = demoIds.draft('lunch');
const COPIED = { name: null, email: 'kopia@firma.sk' };

const store = (state: DemoState, body: string) => {
  state.drafts = state.drafts.map((draft) => (draft.id === LUNCH ? { ...draft, body } : draft));
};

const lunchBody = (state: DemoState) => state.drafts.find(({ id }) => id === LUNCH)?.body;

const openComposed = async () => {
  await openFromDrafts('Obed v piatok?');
  const dialog = await screen.findByRole('dialog', { name: 'Nová správa' });
  return within(dialog).getByRole('textbox', { name: 'Text správy' });
};

const openReply = async () => {
  await openThreadBySubject('Obed v piatok?');
  press('r', {}, document.body);
  return replyField();
};

const closing = async () => {
  closeWindow();
  await settle();
};

const EDITORS = [
  { editor: 'a composer', open: openComposed, prepare: () => seeded({ cc: [COPIED] }) },
  { editor: 'a reply', open: openReply, prepare: () => seeded() },
];

describe('a save of a draft whose response was lost', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('is followed by another save after the text was changed back', async () => {
    const state = seeded({ cc: [COPIED], body: 'Text A' });
    const count = state.drafts.length;
    let lost = 0;
    await start(state, {
      draftWrites: () => {
        if (lost > 0) {
          return Promise.resolve();
        }
        lost += 1;
        store(state, 'Text B');
        return Promise.reject(new Error('spojenie sa prerušilo'));
      },
    });
    const field = await openComposed();
    change(field, 'Text B');
    await settle(AUTOSAVE_DELAY_MS + 200);
    expect(lunchBody(state)).toBe('Text B');
    change(field, 'Text A');
    await closing();

    expect(lunchBody(state)).toBe('Text A');
    expect(state.drafts).toHaveLength(count);
  });
});

describe('white space at the ends of a draft', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it.each([
    { change: 'added indentation', before: 'Text', after: '  Text' },
    { change: 'removed indentation', before: '  Text', after: 'Text' },
    { change: 'added blank lines', before: 'Text', after: 'Text\n\n' },
  ])('is saved from a composer: $change', async ({ before, after }) => {
    const state = seeded({ cc: [COPIED], body: before });
    await start(state);
    change(await openComposed(), after);
    await closing();
    expect(lunchBody(state)).toBe(after);
  });

  it('is saved from a reply when the stored indentation was removed', async () => {
    const state = seeded({ body: '  Text' });
    await start(state);
    change(await openReply(), 'Text');
    await closing();
    expect(lunchBody(state)).toBe('Text');
  });

  it.each(
    EDITORS.flatMap((one) =>
      ['  Text\n\n', 'Prvý\r\nDruhý\r\n'].map((body) => ({
        ...one,
        body,
        shown: JSON.stringify(body),
      })),
    ),
  )('stays as stored when $editor was only opened: $shown', async ({ open, prepare, body }) => {
    const state = prepare();
    store(state, body);
    let writes = 0;
    await start(state, {
      draftWrites: () => {
        writes += 1;
        return Promise.resolve();
      },
    });
    await open();
    await closing();
    expect(lunchBody(state)).toBe(body);
    expect(writes).toBe(0);
  });

  it('does not take other line endings for a change', async () => {
    const state = seeded({ cc: [COPIED], body: 'Prvý\r\nDruhý' });
    await start(state);
    const field = await openComposed();
    change(field, 'Prvý\nDruhý a tretí');
    change(field, 'Prvý\nDruhý');
    await closing();
    expect(lunchBody(state)).toBe('Prvý\r\nDruhý');
  });
});
