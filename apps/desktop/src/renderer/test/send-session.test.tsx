// @vitest-environment jsdom
import type { MailClient } from '@relay/client';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { selectFolder } from '../src/features/mail/navigation';
import type { SessionController } from '../src/session/SessionController';
import { INBOX } from '../src/state/folders';
import { useToastStore } from '../src/state/toast-store';
import { demoClient, gate, openThreadBySubject, press, settle } from './features-support';
import { deliverQueuedSends, openComposer, UNDO_WINDOW_MS } from './support/composer';
import { renderApp, resetStores } from './support/render-app';

const PRIVATE_TEXT = 'Súkromná správa prvého používateľa';
const PRIVATE_EMAIL = 'tajny@firma.sk';
const PRIVATE_SUBJECT = 'Súkromný predmet';

const start = async (first: MailClient, undoSendMs: number) => {
  const second = demoClient();
  const clients = [first, second];
  const { session } = renderApp({ demo: () => clients.shift() ?? second, undoSendMs });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
  return { session, second };
};

const sendPrivateMessage = () => {
  const dialog = openComposer();
  const body = within(dialog).getByRole('textbox', { name: 'Text správy' });
  act(() => {
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Komu' }), {
      target: { value: `${PRIVATE_EMAIL}, ` },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Predmet' }), {
      target: { value: PRIVATE_SUBJECT },
    });
  });
  act(() => {
    fireEvent.change(body, { target: { value: PRIVATE_TEXT } });
  });
  press('Enter', { ctrlKey: true }, body);
};

const clickUndo = () => {
  act(() => {
    fireEvent.click(screen.getByRole('button', { name: /^Späť Z/ }));
  });
};

const signInAsSomeoneElse = async (session: SessionController) => {
  await act(() => session.continueOffline());
  act(() => {
    session.finishOnboarding();
  });
  await screen.findByRole('region', { name: 'Na rade' });
  act(() => {
    selectFolder(INBOX);
  });
  await screen.findByRole('listbox', { name: 'Konverzácie' });
};

const expectNothingPrivate = async (second: MailClient) => {
  const { toast, failure } = useToastStore.getState();
  const shown = `${toast?.message ?? ''} ${failure?.message ?? ''}`;
  expect(shown).not.toContain(PRIVATE_EMAIL);
  expect(shown).not.toContain('nie je uložená');
  expect(screen.queryByRole('button', { name: /^Späť Z/ })).toBeNull();
  press('z', {}, document.body);
  expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
  await settle();
  expect((await second.listDrafts()).map((draft) => draft.body)).not.toContain(PRIVATE_TEXT);
};

describe('sends after the session changed', () => {
  beforeEach(resetStores);
  afterEach(resetStores);

  it('closes a reopened message when the session expires', async () => {
    const { session, second } = await start(demoClient(), UNDO_WINDOW_MS);
    sendPrivateMessage();
    clickUndo();
    const reopened = await screen.findByRole('dialog', { name: 'Nová správa' });
    expect(within(reopened).getByRole('textbox', { name: 'Text správy' })).toHaveProperty(
      'value',
      PRIVATE_TEXT,
    );

    act(() => {
      session.goTo('auth');
    });
    await signInAsSomeoneElse(session);

    expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
    await expectNothingPrivate(second);
  });

  it('does not open a forward that finished loading in the next session', async () => {
    const base = demoClient();
    const requested = gate();
    const loading = gate();
    let hold = false;
    const first: MailClient = {
      ...base,
      getMessageBody: async (id) => {
        if (hold) {
          requested.open();
          await loading.wait();
        }
        return base.getMessageBody(id);
      },
      getThread: async (id) => {
        if (hold) {
          requested.open();
          await loading.wait();
        }
        return base.getThread(id);
      },
    };
    const { session } = await start(first, UNDO_WINDOW_MS);
    await openThreadBySubject('Obed v piatok?');
    hold = true;
    press('j', {}, document.body);
    press('f', {}, document.body);
    await act(() => requested.wait());

    act(() => {
      session.goTo('auth');
    });
    await signInAsSomeoneElse(session);
    loading.open();
    await settle(60);

    expect(screen.queryByRole('dialog', { name: 'Nová správa' })).toBeNull();
  });

  it('forgets an unsaved cancelled message on logout', async () => {
    const first: MailClient = {
      ...demoClient(),
      createDraft: () => Promise.reject(new Error('disk je plný')),
    };
    const { session, second } = await start(first, UNDO_WINDOW_MS);
    sendPrivateMessage();
    openComposer();
    clickUndo();
    await screen.findByText(/Zrušená správa nie je uložená/);

    await act(() => session.logout());
    await signInAsSomeoneElse(session);

    await expectNothingPrivate(second);
  });

  it('ignores a save that fails after the session expired', async () => {
    const saving = gate();
    const first: MailClient = {
      ...demoClient(),
      createDraft: async () => {
        await saving.wait();
        return Promise.reject(new Error('relácia vypršala'));
      },
    };
    const { session, second } = await start(first, UNDO_WINDOW_MS);
    sendPrivateMessage();
    openComposer();
    clickUndo();

    act(() => {
      session.goTo('auth');
    });
    await signInAsSomeoneElse(session);
    saving.open();
    await settle();

    await expectNothingPrivate(second);
  });

  it('does not show who a message went to after the session changed', async () => {
    const base = demoClient();
    const started = gate();
    const sending = gate();
    const first: MailClient = {
      ...base,
      send: async (body) => {
        started.open();
        await sending.wait();
        return base.send(body);
      },
    };
    const { session, second } = await start(first, 20);
    sendPrivateMessage();
    await act(() => started.wait());

    act(() => {
      session.goTo('auth');
    });
    await signInAsSomeoneElse(session);
    sending.open();
    await settle();

    await expectNothingPrivate(second);
  });

  it('never starts a send that was still waiting for a draft save when the session ended', async () => {
    const base = demoClient();
    const saveStarted = gate();
    const saving = gate();
    const sent: string[] = [];
    const first: MailClient = {
      ...base,
      createDraft: async (content) => {
        saveStarted.open();
        await saving.wait();
        return base.createDraft(content);
      },
      send: (body) => {
        sent.push(body.source);
        return base.send(body);
      },
    };
    const { session, second } = await start(first, UNDO_WINDOW_MS);
    const dialog = openComposer();
    const body = within(dialog).getByRole('textbox', { name: 'Text správy' });
    act(() => {
      fireEvent.change(within(dialog).getByRole('textbox', { name: 'Komu' }), {
        target: { value: `${PRIVATE_EMAIL}, ` },
      });
      fireEvent.change(within(dialog).getByRole('textbox', { name: 'Predmet' }), {
        target: { value: PRIVATE_SUBJECT },
      });
    });
    act(() => {
      fireEvent.change(body, { target: { value: PRIVATE_TEXT } });
    });
    await act(() => saveStarted.wait());
    press('Enter', { ctrlKey: true }, body);

    act(() => {
      session.goTo('auth');
    });
    await signInAsSomeoneElse(session);
    saving.open();
    await settle();

    await expectNothingPrivate(second);
    await deliverQueuedSends();
    expect(sent).toEqual([]);
    expect((await base.listDrafts()).map((draft) => draft.body)).toContain(PRIVATE_TEXT);
  });

  it('reports a failed send without its details after the session changed', async () => {
    const started = gate();
    const sending = gate();
    const first: MailClient = {
      ...demoClient(),
      send: async () => {
        started.open();
        await sending.wait();
        return Promise.reject(new Error(`550 ${PRIVATE_EMAIL} neexistuje`));
      },
    };
    const { session, second } = await start(first, 20);
    sendPrivateMessage();
    await act(() => started.wait());

    act(() => {
      session.goTo('auth');
    });
    await signInAsSomeoneElse(session);
    sending.open();

    await waitFor(() => {
      expect(useToastStore.getState().failure?.message).toBe(
        'Správu sa nepodarilo odoslať pred odhlásením',
      );
    });
    await expectNothingPrivate(second);
  });
});
