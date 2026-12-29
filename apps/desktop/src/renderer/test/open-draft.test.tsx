// @vitest-environment jsdom
import { demoIds } from '@relay/client/demo';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openThreadBySubject, press } from './features-support';
import { deliverQueuedSends } from './support/composer';
import { resetStores } from './support/render-app';
import {
  change,
  lunchDraft,
  lunchMessages,
  openFromDrafts,
  recipient,
  replyField,
  seeded,
  start,
  STORED,
} from './support/stored-reply';

describe('opening a stored reply', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('keeps its recipient and message from the drafts list although a newer mail came', async () => {
    const state = seeded();
    await start(state);
    await openFromDrafts('Obed v piatok?');
    const area = await replyField();
    expect(recipient()).toBe(STORED.name);

    change(area, 'Upravený text');
    press('Escape', {}, area);
    await waitFor(() => {
      expect(lunchDraft(state)).toMatchObject({
        body: 'Upravený text',
        to: [STORED],
        inReplyToMessageId: demoIds.message('c-lunch-m0'),
      });
    });
  });

  it('keeps its recipient when the reply is reopened with R and sent', async () => {
    const state = seeded();
    await start(state);
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);
    const area = await replyField();
    expect(recipient()).toBe(STORED.name);

    press('Enter', { ctrlKey: true }, area);
    await deliverQueuedSends();
    await waitFor(() => {
      expect(lunchMessages(state).at(-1)?.to).toEqual([STORED]);
    });
  });

  it('opens a reply to several people in the full editor', async () => {
    const cc = [{ name: null, email: 'kopia@firma.sk' }];
    const state = seeded({ cc });
    await start(state);
    await openThreadBySubject('Obed v piatok?');
    press('r', {}, document.body);

    const dialog = await screen.findByRole('dialog', { name: 'Nová správa' });
    expect(within(dialog).getByText('kopia@firma.sk')).toBeTruthy();
    press('Escape', {}, within(dialog).getByRole('textbox', { name: 'Text správy' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
    });
    expect(lunchDraft(state).cc).toEqual(cc);
  });
});
