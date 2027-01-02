// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setUi, useUiStore } from '../src/state/ui-store';
import { HERMES_WORK } from './support/agent-work-bridge';
import { renderWith, resetWork } from './support/open-work';
import { hermesDetail, workStub } from './support/work-fixture';

const openSettings = (): void => {
  act(() => {
    setUi({ overlay: { kind: 'settings', section: 'notifications', adding: false } });
  });
};

const toggle = (name: string): void => {
  fireEvent.click(screen.getByRole('switch', { name }));
};

const isOn = (name: string): boolean =>
  screen.getByRole('switch', { name }).getAttribute('aria-checked') === 'true';

describe('notifications about agents in the window', () => {
  afterEach(resetWork);

  it('opens the clicked run and closes the settings', async () => {
    const { agents, stub } = workStub(hermesDetail());
    renderWith(stub);
    openSettings();
    await screen.findByRole('switch', { name: 'Upozorniť: Zlyhanie' });
    act(() => {
      agents.requestOpen({ run: 'hermes:session-1', work: HERMES_WORK });
    });

    expect(await screen.findByRole('feed')).toBeDefined();
    expect(useUiStore.getState()).toMatchObject({
      overlay: null,
      agentRunKey: 'hermes:session-1',
      folder: { kind: 'agentRun', ref: HERMES_WORK },
    });
  });

  it('selects a T3 Code run in its list and opens the whole list for more of them', async () => {
    const { agents, stub } = workStub();
    renderWith(stub);
    await waitFor(() => {
      expect(agents.awaitingOpens).toBe(1);
    });
    act(() => {
      agents.requestOpen({ run: 't3:stroj/vlakno', work: null });
    });
    expect(useUiStore.getState()).toMatchObject({
      agentRunKey: 't3:stroj/vlakno',
      folder: { kind: 'agents', source: 't3' },
    });

    act(() => {
      agents.requestOpen({ run: null, work: null });
    });
    expect(useUiStore.getState()).toMatchObject({
      agentRunKey: null,
      folder: { kind: 'agents', source: null },
    });
  });

  it('describes what a notification shows and promises no title', async () => {
    const { stub } = workStub();
    renderWith(stub);
    openSettings();
    const note = await screen.findByText(/Platí nezávisle od nastavenia pošty/);

    expect(note.textContent).toContain(
      'Upozornenie ukáže zdroj, čo sa stalo, kód úlohy a miesto (firmu, profil, projekt alebo počítač), nikdy nie názov ani text.',
    );
  });

  it('saves what the owner wants to hear about, also by source', async () => {
    const { stub } = workStub();
    renderWith(stub);
    openSettings();
    await screen.findByRole('switch', { name: 'Upozorniť: Čaká na mňa' });
    expect(
      ['Čaká na mňa', 'Zlyhanie', 'Dokončenie'].map((name) => isOn(`Upozorniť: ${name}`)),
    ).toEqual([true, true, false]);

    toggle('Upozorniť: Dokončenie');
    toggle('Upozornenia zo zdroja Hermes');
    await waitFor(() => {
      expect(isOn('Upozorniť: Dokončenie')).toBe(true);
      expect(isOn('Upozornenia zo zdroja Hermes')).toBe(false);
    });
    toggle('Upozornenia zo zdroja Paperclip');
    toggle('Upozornenia zo zdroja Hermes');

    await waitFor(() => {
      expect(
        ['T3 Code', 'Hermes', 'Paperclip'].map((name) => isOn(`Upozornenia zo zdroja ${name}`)),
      ).toEqual([true, true, false]);
    });
  });
});
