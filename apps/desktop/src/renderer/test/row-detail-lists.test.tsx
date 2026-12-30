// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openContextMenu } from '../src/features/context-menu/context-menu-store';
import { createBrowserPlatform } from '../src/platform/BrowserPlatform';
import { AGENTS, type Folder, NEXT } from '../src/state/folders';
import { setUi, useUiStore } from '../src/state/ui-store';
import { demoClient, press } from './features-support';
import { AgentBridgeStub } from './support/agent-bridge';
import { agentsFixture } from './support/agents-fixture';
import { renderApp, resetStores, storageWith } from './support/render-app';

const WIDTH = window.innerWidth;
const opened: string[] = [];
const panel = () => screen.queryByRole('complementary', { name: 'Pravý panel' });
const key = (name: string) => press(name, {}, document.body);

const start = async (folder: Folder, list: string) => {
  window.innerWidth = 728;
  const agents = new AgentBridgeStub();
  agents.overview = agentsFixture();
  const platform = {
    ...createBrowserPlatform(storageWith({ mode: 'local' }), openContextMenu),
    bridge: agents.bridge,
    openExternal: (url: string) => {
      opened.push(url);
    },
  };
  renderApp({ demo: demoClient, platform, folder });
  act(() => {
    setUi({ leftUser: null });
  });
  const box = await screen.findByRole('listbox', { name: list });
  await waitFor(() => {
    expect(within(box).getAllByRole('option', { selected: true })).toHaveLength(1);
  });
  return box;
};

const selected = (box: HTMLElement) => within(box).getByRole('option', { selected: true });

describe.each([
  [AGENTS, 'Úlohy agentov'],
  [NEXT, 'Čo na teba čaká'],
] as const)('real list %#', (folder, name) => {
  beforeEach(() => {
    resetStores();
    opened.length = 0;
  });
  afterEach(() => {
    window.innerWidth = WIDTH;
    resetStores();
  });

  it('reveals the selected row again', async () => {
    const box = await start(folder, name);
    expect(panel()).toBeNull();
    fireEvent.click(selected(box));
    expect(panel()).not.toBeNull();
    key('Escape');
    expect(panel()).toBeNull();
    fireEvent.click(selected(box));
    expect(panel()).not.toBeNull();
    key('Escape');
    key('Enter');
    expect(panel()).not.toBeNull();
    expect(opened).toEqual([]);
    expect(useUiStore.getState()).toMatchObject({ folder, openThreadId: null });
  });

  it('moves by one row and keeps chords apart', async () => {
    const box = await start(folder, name);
    const rows = within(box).getAllByRole('option');
    const at = () => within(box).getAllByRole('option').indexOf(selected(box));
    expect(rows.length).toBeGreaterThanOrEqual(3);
    const from = at();
    key('ArrowDown');
    expect(at()).toBe(from + 1);
    key('j');
    expect(at()).toBe(from + 2);
    key('k');
    key('ArrowUp');
    expect(at()).toBe(from);
    key('g');
    key('o');
    expect(opened).toEqual([]);
    expect(useUiStore.getState()).toMatchObject({ folder, openThreadId: null });
    key('g');
    key('t');
    expect(useUiStore.getState().folder).toEqual({ kind: 'view', view: 'sent' });
  });

  it('opens with O at once', async () => {
    await start(folder, name);
    key('o');
    const { openThreadId, openConversationId } = useUiStore.getState();
    expect(opened.length > 0 || openThreadId !== null || openConversationId !== null).toBe(true);
  });
});
