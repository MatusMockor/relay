import { sendQueue } from '@relay/client';
import { demoIds } from '@relay/client/demo';
import { type ComposerSession, newMailSession } from '@relay/client/mobile';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { useSendMail } from '../src/compose/use-send-mail';
import { AppProviders } from '../src/composition/AppProviders';
import { actionClient } from './support/action-client';
import { SENT_TOAST, toastText } from './support/composer';
import { testDependencies, testQueryClient } from './support/render-mobile';
import { sendRecorder } from './support/send-recorder';

describe('useSendMail', () => {
  const setup = async () => {
    const recorder = sendRecorder();
    const { base } = actionClient({ outbox: recorder.outbox });
    const dependencies = testDependencies({ client: base });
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
      content: { ...start.content, subject: 'Víkend', body: 'Ahoj' },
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
