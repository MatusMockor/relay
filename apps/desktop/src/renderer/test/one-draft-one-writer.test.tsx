// @vitest-environment jsdom
import { demoIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openThread } from '../src/features/mail/navigation';
import { gate, openThreadBySubject, press, settle } from './features-support';
import { resetStores } from './support/render-app';
import { bodies, change, replyField, seeded, start } from './support/stored-reply';

const THREAD = 'Obed v piatok?';

const openReply = async () => {
  await openThreadBySubject(THREAD);
  press('r', {}, document.body);
  return replyField();
};

const replyAgain = () => {
  act(() => {
    openThread(demoIds.thread('c-lunch'));
  });
  press('r', {}, document.body);
  return replyField();
};

describe('a draft that is still being saved or sent', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('is not opened by a new reply, so a cancelled send does not lose either text', async () => {
    const state = seeded();
    await start(state);
    const area = await openReply();
    change(area, 'Odosielaná odpoveď');
    press('Enter', { ctrlKey: true }, area);

    const second = await replyAgain();
    expect(second.value).toBe('');
    change(second, 'Druhá odpoveď');
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /^Späť Z/ }));
    });
    await settle();
    press('Escape', {}, second);
    await waitFor(() => {
      expect(bodies(state)).toEqual(
        expect.arrayContaining(['Odosielaná odpoveď', 'Druhá odpoveď']),
      );
    });
  });

  it('opens again with the newest text while it is being saved', async () => {
    const state = seeded();
    const saving = gate();
    await start(state, { draftWrites: () => saving.wait() });
    const area = await openReply();
    change(area, 'Rozpísaná odpoveď');
    press('Escape', {}, area);

    const again = await replyAgain();
    expect(again.value).toBe('Rozpísaná odpoveď');
    change(again, 'Rozpísaná odpoveď a pokračovanie');
    saving.open();
    await settle();
    press('Escape', {}, await replyField());
    await waitFor(() => {
      expect(state.drafts.find(({ id }) => id === demoIds.draft('lunch'))?.body).toBe(
        'Rozpísaná odpoveď a pokračovanie',
      );
    });
    expect(bodies(state).filter((body) => body.startsWith('Rozpísaná'))).toHaveLength(1);
  });
});
