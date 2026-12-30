// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AGENTS } from '../src/state/folders';
import { setUi } from '../src/state/ui-store';
import { AgentBridgeStub } from './support/agent-bridge';
import { agentsFixture } from './support/agents-fixture';
import { press, renderNext, resetNext } from './support/render-next';

const list = () => within(screen.getByRole('listbox', { name: 'Úlohy agentov' }));

const selected = () =>
  list().getByRole('option', { selected: true }).querySelector('.subj')?.textContent;

const show = async () => {
  const agents = new AgentBridgeStub();
  agents.overview = agentsFixture();
  const shown = renderNext({ bridge: agents.bridge });
  act(() => {
    setUi({ folder: AGENTS });
  });
  await screen.findByRole('listbox', { name: 'Úlohy agentov' });
  return shown;
};

describe('keys of the agents view', () => {
  beforeEach(resetNext);

  afterEach(resetNext);

  it.each(['Enter', 'o'])('opens a run once while %s is held', async (key) => {
    const { opened } = await show();
    press('ArrowDown');
    expect(selected()).toBe('older-question');

    press(key);
    fireEvent.keyDown(document.body, { key, repeat: true });
    fireEvent.keyDown(document.body, { key, repeat: true });
    expect(opened).toEqual(['https://t3.example.test/older-question']);

    press(key);
    expect(opened).toHaveLength(2);
  });

  it('keeps moving while an arrow is held', async () => {
    await show();
    press('ArrowDown');
    fireEvent.keyDown(document.body, { key: 'ArrowDown', repeat: true });

    expect(selected()).toBe('broken');
  });

  it.each(['contact', 'calendar'] as const)(
    'leaves the keys to a focused button of the right panel with the tab %s',
    async (rightTab) => {
      const { opened } = await show();
      act(() => {
        setUi({ rightTab });
      });
      const panel = within(screen.getByRole('complementary', { name: 'Pravý panel' }));
      const button = panel.getAllByRole('button').at(-1);
      button?.focus();
      expect(document.activeElement).toBe(button);
      ['ArrowDown', 'j', 'Enter', 'o'].forEach((key) => {
        fireEvent.keyDown(document.activeElement ?? document.body, { key });
      });

      expect(selected()).toBe('newer-question');
      expect(opened).toEqual([]);
    },
  );
});
