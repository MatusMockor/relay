import { sendQueue } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import { act, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../src/composition/AppProviders';
import { type ComposerSession, newMailSession } from '../src/compose/composer-session';
import { useSendMail } from '../src/compose/use-send-mail';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { showToast, useToastStore } from '../src/state/toast-store';
import { actionClient } from './support/action-client';
import {
  advance,
  fillNewMail,
  openNewMail,
  openReply,
  queryEditor,
  renderCompose,
  renderReply,
  send,
  SENT_TOAST,
  toastText,
  UNDO_MS,
  UNSENT,
  values,
  write,
} from './support/composer';
import { hold } from './support/list-clients';
import { tap } from './support/mail-list';
import { testDependencies, testQueryClient } from './support/render-mobile';
import { failingWhile, sendRecorder } from './support/send-recorder';
import { findInbox, queryLayer } from './support/thread-screen';

const FAILURE_MS = 10_000;

const unsent = () => screen.queryAllByRole('button', UNSENT);

const unsentNames = () => unsent().map((button) => button.getAttribute('aria-label'));

const discard = (): void => {
  tap('Zavrieť');
  tap('Zahodiť');
  expect(queryEditor()).toBeNull();
};

const renderFailing = async () => {
  const failure: { message: string | null } = { message: 'Nejde to' };
  const rendered = await renderCompose({ onSend: failingWhile(failure) });
  fillNewMail('Prvý');
  vi.useFakeTimers();
  send();
  return { ...rendered, failure };
};

describe('recovery after sending', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends a mail whose toast was replaced', async () => {
    const { sent } = await renderCompose();
    fillNewMail();
    vi.useFakeTimers();
    send();
    act(() => {
      showToast('Hotovo');
    });
    expect(screen.queryByRole('button', { name: 'Späť' })).toBeNull();
    await advance(UNDO_MS - 1);
    expect(sent).toEqual([]);
    await advance(1);
    expect(sent).toHaveLength(1);
  });

  it('never reopens a mail that is already being sent', async () => {
    const gate = hold();
    const { sent } = await renderCompose({ onSend: () => gate.released });
    fillNewMail();
    vi.useFakeTimers();
    send();
    const undo = useToastStore.getState().toast?.action?.run;
    expect(undo).toBeDefined();
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
    act(() => {
      undo?.();
    });
    expect(queryEditor()).toBeNull();
    expect(toastText()).toBeNull();
    gate.release();
    await advance(0);
    act(() => {
      undo?.();
    });
    expect(queryEditor()).toBeNull();
    expect(unsent()).toEqual([]);
    expect(sent).toHaveLength(1);
  });

  it('keeps both texts when a mail is undone while another editor is open', async () => {
    const { drafts } = await renderCompose();
    fillNewMail('Prvý', 'Starší text');
    const first = values();
    vi.useFakeTimers();
    send();
    openNewMail();
    write('Text', 'Novší text');
    tap('Späť');
    expect(toastText()).toBe('Mail sa neodoslal a čaká ako Neodoslaný mail');
    expect(values().body).toBe('Novší text');
    await advance(FAILURE_MS);
    expect(drafts()).toEqual([]);
    expect(values().body).toBe('Novší text');
    expect(unsent().map((button) => button.closest('[inert]') !== null)).toEqual([true]);
    discard();
    expect(unsentNames()).toEqual(['Neodoslaný mail, Prvý, Otvoriť']);
    unsent()[0]?.click();
    await advance(0);
    expect(values()).toEqual(first);
    discard();
    expect(unsent()).toEqual([]);
  });

  it('queues exactly what was sent, whatever is written next', async () => {
    const { drafts } = await renderCompose();
    fillNewMail('Prvý', 'Starší text');
    vi.useFakeTimers();
    send();
    fillNewMail('Druhý', 'Novší text');
    await advance(UNDO_MS);
    expect(drafts().map(({ subject, body }) => [subject, body])).toEqual([['Prvý', 'Starší text']]);
    expect(values()).toMatchObject({ subject: 'Druhý', body: 'Novší text' });
  });

  it('keeps both texts when sending fails while another editor is open', async () => {
    const { failure, drafts } = await renderFailing();
    openNewMail();
    write('Text', 'Novší text');
    await advance(UNDO_MS);
    expect(toastText()).toBe('Odoslanie zlyhalo: Nejde to');
    tap('Otvoriť');
    expect(toastText()).toBe('Najprv zatvor rozpísaný mail. Neodoslaný mail zostáva uložený.');
    expect(values().body).toBe('Novší text');
    discard();
    expect(unsent()).toHaveLength(1);
    unsent()[0]?.click();
    await advance(0);
    expect(values()).toMatchObject({ subject: 'Prvý', chips: ['a@b.sk'] });
    failure.message = null;
    send();
    await advance(UNDO_MS);
    expect(drafts()).toHaveLength(2);
    expect(unsent()).toEqual([]);
  });

  it('keeps the text after the error toast is gone', async () => {
    await renderFailing();
    await advance(UNDO_MS);
    await advance(FAILURE_MS - 1);
    expect(screen.getByRole('button', { name: 'Otvoriť' })).toBeDefined();
    await advance(1);
    expect(toastText()).toBeNull();
    for (const name of ['Úlohy', 'Pošta']) {
      act(() => {
        screen.getByRole('tab', { name }).click();
      });
      expect(unsent()).toHaveLength(1);
    }
    unsent()[0]?.click();
    await advance(0);
    expect(values()).toMatchObject({ subject: 'Prvý', body: 'Ahoj, prídeš?' });
    expect(useMobileUi.getState().composer?.recipientText).toBe('Jana <jana@b.sk>');
  });

  it('keeps every failed mail when their toasts replace each other', async () => {
    const { sent } = await renderFailing();
    fillNewMail('Druhý');
    send();
    await advance(UNDO_MS);
    expect(sent).toHaveLength(2);
    expect(unsentNames()).toEqual([
      'Neodoslaný mail, Prvý, Otvoriť',
      'Neodoslaný mail, Druhý, Otvoriť',
    ]);
    tap('Otvoriť');
    expect(values().subject).toBe('Druhý');
    discard();
    expect(unsent()).toHaveLength(1);
  });

  it('reopens the thread of a failed reply from the entry', async () => {
    const { thread } = await findInbox(actionClient(), () => true);
    await renderReply(thread.id, { onSend: () => Promise.reject(new Error('Nejde to')) });
    openReply();
    write('Text', 'Odpoveď, ktorá sa nestratí');
    vi.useFakeTimers();
    send();
    await advance(UNDO_MS + FAILURE_MS);
    expect(queryLayer()).toBeNull();
    unsent()[0]?.click();
    await advance(0);
    expect(queryLayer()).not.toBeNull();
    expect(values()).toMatchObject({ title: 'Odpoveď', body: 'Odpoveď, ktorá sa nestratí' });
  });

  it('keeps an open thread when new mail above it is sent', async () => {
    const { thread } = await findInbox(actionClient(), () => true);
    await renderCompose();
    fillNewMail();
    vi.useFakeTimers();
    send();
    act(() => {
      useMobileUi.getState().openThread(thread.id, 'mail');
    });
    tap('Späť');
    expect(queryLayer()).not.toBeNull();
    send();
    expect(useMobileUi.getState().opened?.threadId).toBe(thread.id);
  });
});

describe('useSendMail', () => {
  const setup = async () => {
    const recorder = sendRecorder();
    const { base } = actionClient();
    const dependencies = testDependencies({ client: recorder.wrap(base) });
    const queryClient = testQueryClient();
    const hook = renderHook(useSendMail, {
      wrapper: ({ children }: { readonly children: ReactNode }) => (
        <AppProviders dependencies={dependencies} queryClient={queryClient}>
          {children}
        </AppProviders>
      ),
    });
    const [account] = await base.listAccounts();
    const start = newMailSession(account ?? ({} as never));
    const session: ComposerSession = {
      ...start,
      content: { ...start.content, body: 'Ahoj' },
      recipientText: 'jana@b.sk',
    };
    const run = (next: ComposerSession) => {
      act(() => {
        hook.result.current(next);
      });
    };
    return { ...hook, ...recorder, session, run };
  };

  it('sends one session once, also after another edit, and after the unmount', async () => {
    const { drafts, session, run, result, unmount } = await setup();
    const latest = result.current;
    run(session);
    run({ ...session, content: { ...session.content, body: 'Iné' } });
    unmount();
    latest(session);
    await sendQueue.flushAll();
    expect(drafts().map(({ body }) => body)).toEqual(['Ahoj']);
  });

  it('sends nothing with a problem and can send after it is fixed', async () => {
    const { drafts, session, run } = await setup();
    run({ ...session, recipientText: '' });
    expect(toastText()).toBeNull();
    run(session);
    expect(toastText()).toBe(SENT_TOAST);
    await act(() => sendQueue.flushAll());
    expect(drafts()).toHaveLength(1);
  });

  it('uses the account from the session', async () => {
    const { drafts, session, run } = await setup();
    run({ ...session, content: { ...session.content, accountId: demoIds.account('fl') } });
    await act(() => sendQueue.flushAll());
    expect(drafts().map(({ accountId }) => accountId)).toEqual([demoIds.account('fl')]);
  });
});
