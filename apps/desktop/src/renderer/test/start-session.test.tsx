// @vitest-environment jsdom
import type { ChatClient, MailClient } from '@relay/client';
import { createDemoChatClient } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { appHistory } from '../src/features/history/app-history';
import { selectFolder } from '../src/features/mail/navigation';
import type { SessionController } from '../src/session/SessionController';
import { INBOX, NEXT, SOURCES } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { demoClient, emptyMailClient, settle } from './features-support';
import { type ContractServer, startContractServer } from './support/contract-server';
import { session as authSession } from './support/fixtures';
import { renderApp, resetStores, storageWith } from './support/render-app';

const folder = () => useUiStore.getState().folder;

const page = (name: string) => screen.findByRole('region', { name });

const inTurn = (clients: readonly (() => MailClient)[]) => {
  const left = [...clients];
  return () => (left.shift() ?? emptyMailClient)();
};

const noChat = (): ChatClient => createDemoChatClient({ connected: false });

const signOutToLocal = async (session: SessionController): Promise<void> => {
  await act(async () => {
    await session.logout();
    await session.continueOffline();
  });
};

describe('the first folder of a new session', () => {
  let server: ContractServer;

  beforeEach(async () => {
    resetStores();
    server = await startContractServer();
  });
  afterEach(async () => {
    resetStores();
    await server.close();
  });

  it('is the sources page when the new session has nothing connected', async () => {
    const { session } = renderApp({
      folder: NEXT,
      demo: inTurn([demoClient, emptyMailClient]),
      demoChat: noChat,
    });
    await page('Na rade');
    act(() => {
      selectFolder(INBOX);
    });

    await signOutToLocal(session);

    expect(await page('Zdroje')).toBeDefined();
    expect(appHistory.can('back')).toBe(false);
  });

  it('is Na rade when the new session has a source', async () => {
    const { session } = renderApp({
      folder: NEXT,
      demo: inTurn([emptyMailClient, demoClient]),
      demoChat: noChat,
    });
    await page('Zdroje');

    await signOutToLocal(session);

    expect(await page('Na rade')).toBeDefined();
    await settle();
    expect(folder()).toEqual(NEXT);
  });

  it('is decided again after signing in to a server', async () => {
    const { session } = renderApp({ folder: NEXT, demoChat: noChat });
    await page('Na rade');
    act(() => {
      selectFolder(INBOX);
    });

    server.handle('auth.login', () => ({ body: authSession('access-1') }));
    await act(async () => {
      await session.verifyServer(server.url);
      await session.authenticate('login', { email: 'jan@domov.sk', password: 'heslo-1234' });
      session.finishOnboarding();
    });

    expect(await page('Zdroje')).toBeDefined();
    expect(folder()).toEqual(SOURCES);
  });

  it('is Na rade with a notice when the accounts could not be loaded after signing in', async () => {
    const { session } = renderApp({ folder: NEXT, demoChat: noChat });
    await page('Na rade');
    server.handle('auth.login', () => ({ body: authSession('access-1') }));
    server.handle('accounts.list', () => ({
      status: 500,
      body: { error: { code: 'internal', message: 'Databáza účtov neodpovedá' } },
    }));

    await act(async () => {
      await session.verifyServer(server.url);
      await session.authenticate('login', { email: 'jan@domov.sk', password: 'heslo-1234' });
    });

    expect(await page('Na rade')).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Pridať e-mailový účet' })).toBeNull();
    const notice = await screen.findByText('Účty pošty sa nepodarilo načítať.');
    server.handle('accounts.list', () => ({ body: [] }));
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Skúsiť znova' }));
    });
    await waitFor(() => {
      expect(notice.isConnected).toBe(false);
    });
  });

  it.each([
    ['Na rade', true],
    ['Zdroje', false],
  ])('is %s when the hidden Slack is connected: %s', async (name, connected) => {
    renderApp({
      folder: NEXT,
      demo: emptyMailClient,
      demoChat: () => createDemoChatClient({ connected }),
      storage: storageWith({ mode: 'local', hiddenSources: ['slack'] }),
    });

    expect(await page(name)).toBeDefined();
  });
});
