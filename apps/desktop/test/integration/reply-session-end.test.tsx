// @vitest-environment jsdom
import './support/node-abort-globals';
import { demoIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openThread, selectFolder } from '../../src/renderer/src/features/mail/navigation';
import { useSessionStore } from '../../src/renderer/src/session/session-store';
import { NEXT } from '../../src/renderer/src/state/folders';
import { useUiStore } from '../../src/renderer/src/state/ui-store';
import { gate, openThreadBySubject, press, settle } from '../../src/renderer/test/features-support';
import { change } from './support/closing-desktop';
import {
  bodies,
  createRecoveryDesktop,
  notices,
  type RecoveryDesktop,
  refuse,
} from './support/recovery-desktop';

const TEXT = 'Ahoj, v piatok o 12:00 idem.';

const typeReply = async (): Promise<void> => {
  await openThreadBySubject('Obed v piatok?');
  press('r', {}, document.body);
  change(await screen.findByRole('textbox', { name: 'Odpoveď' }), TEXT);
};

const inSession = (): boolean => useSessionStore.getState().services !== null;

describe('an open reply when the session ends', () => {
  let desktop: RecoveryDesktop;
  const saved = () => bodies(desktop.state).filter((body) => body === TEXT);

  beforeEach(async () => {
    desktop = await createRecoveryDesktop();
  });
  afterEach(() => desktop.end());

  it.each([
    ['open', () => undefined],
    [
      'just left',
      () => {
        selectFolder(NEXT);
      },
    ],
  ])('is saved before signing out when it is %s', async (_name, leave) => {
    const writing = gate();
    const { session } = await desktop.start({ draftWrites: writing.wait });
    await typeReply();
    act(leave);

    const leaving = session.logout();
    await settle();
    expect(inSession()).toBe(true);
    expect(saved()).toEqual([]);

    writing.open();
    await act(() => leaving);
    expect(inSession()).toBe(false);
    expect(saved()).toEqual([TEXT]);
    expect(await desktop.copies()).toEqual([]);
  });

  it('waits also for a reply that was left while signing out', async () => {
    const [first, second] = [gate(), gate()];
    const waits = [first.wait, second.wait];
    const { session } = await desktop.start({
      draftWrites: () => waits.shift()?.() ?? Promise.resolve(),
    });
    await typeReply();
    const leaving = session.logout();
    act(() => {
      openThread(demoIds.thread('fl-dph'));
    });
    await screen.findByRole('button', { name: 'Odpovedať' });
    press('r', {}, document.body);
    change(await screen.findByRole('textbox', { name: 'Odpoveď' }), 'Druhá odpoveď');
    act(() => {
      selectFolder(NEXT);
    });

    first.open();
    await settle();
    expect(inSession()).toBe(true);

    second.open();
    await act(() => leaving);
    expect(inSession()).toBe(false);
    expect(bodies(desktop.state)).toEqual(expect.arrayContaining([TEXT, 'Druhá odpoveď']));
  });

  it('stays on this device when it could not be saved before signing out', async () => {
    const { session } = await desktop.start({ draftWrites: refuse });
    await typeReply();

    await act(() => session.logout());

    expect(inSession()).toBe(false);
    expect(useUiStore.getState().reply).toBeNull();
    expect(await desktop.copies()).toEqual([TEXT]);
  });

  it('does not open in the next session when saving fails after the session expired', async () => {
    const writing = gate();
    const answers = [() => writing.wait().then(refuse)];
    const { session } = await desktop.start({
      draftWrites: () => answers.shift()?.() ?? Promise.resolve(),
    });
    await typeReply();

    act(() => {
      session.goTo('auth');
    });
    await act(() => session.continueOffline());
    act(() => {
      session.finishOnboarding();
    });
    await screen.findByRole('region', { name: 'Na rade' });
    writing.open();

    await waitFor(async () => {
      expect(await desktop.copies()).toEqual([TEXT]);
    });
    await waitFor(() => {
      expect(notices()).toHaveLength(1);
    });
    expect(useUiStore.getState()).toMatchObject({ reply: null, openThreadId: null });
    expect(saved()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Otvoriť' }));
    expect(await screen.findByDisplayValue(TEXT)).toBeDefined();
  });
});

describe('an open reply without loaded accounts', () => {
  let desktop: RecoveryDesktop;

  beforeEach(async () => {
    desktop = await createRecoveryDesktop();
  });
  afterEach(() => desktop.end());

  it('is saved when the window closes', async () => {
    const { close } = await desktop.start({ accountReads: refuse });
    await typeReply();
    await close();
    expect(bodies(desktop.state)).toContain(TEXT);
  });

  it('stays on this device when the window closes and saving fails', async () => {
    const { close } = await desktop.start({ accountReads: refuse, draftWrites: refuse });
    await typeReply();
    await close();
    expect(await desktop.copies()).toEqual([TEXT]);
  });
});
