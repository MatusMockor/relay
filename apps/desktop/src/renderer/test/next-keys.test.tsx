// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { INBOX, NEXT } from '../src/state/folders';
import { useUiStore } from '../src/state/ui-store';
import { AgentBridgeStub, agentRun, agentSnapshot } from './support/agent-bridge';
import {
  nextRows,
  press,
  renderNext,
  resetNext,
  rowTitled,
  selectedTitle,
} from './support/render-next';

const minutesAgo = (minutes: number): string =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const finished = (id: string, minutes: number) =>
  agentRun({ source: 't3', id, title: id, state: 'done', updatedAt: minutesAgo(minutes) });

const RUNS = [finished('Prvá', 10), finished('Druhá', 20), finished('Tretia', 30)];

describe('keys and opened runs of the next view', () => {
  let agents: AgentBridgeStub;

  const publish = async (runs: typeof RUNS) => {
    const snapshot = agentSnapshot({ source: 't3', runs });
    agents.overview = [snapshot];
    await act(async () => {
      agents.publish({ type: 'source.changed', snapshot });
      await Promise.resolve();
    });
  };

  const show = async () => {
    const shown = renderNext({ bridge: agents.bridge });
    await waitFor(() => {
      expect(rowTitled('Tretia')).toBeDefined();
      expect(document.querySelector('.nx-wait')).toBeNull();
    });
    return shown;
  };

  beforeEach(() => {
    resetNext();
    agents = new AgentBridgeStub();
    agents.overview = [agentSnapshot({ source: 't3', runs: RUNS })];
  });

  afterEach(resetNext);

  it.each(['Enter', 'o'])(
    'opens one run while %s is held and selects the next one',
    async (key) => {
      const { opened } = await show();
      fireEvent.click(rowTitled('Prvá') ?? document.body);
      press(key);
      await waitFor(() => {
        expect(selectedTitle()).toBe('Druhá');
      });
      fireEvent.keyDown(document.body, { key, repeat: true });
      fireEvent.keyDown(document.body, { key, repeat: true });

      expect(opened).toEqual([RUNS[0]?.url]);
      expect(rowTitled('Prvá')).toBeUndefined();
      expect(selectedTitle()).toBe('Druhá');
      press(key);
      expect(opened).toEqual([RUNS[0]?.url, RUNS[1]?.url]);
    },
  );

  it('keeps moving while an arrow is held', async () => {
    await show();
    const titles = nextRows().map((row) => row.querySelector('b')?.textContent);
    press('ArrowDown');
    fireEvent.keyDown(document.body, { key: 'ArrowDown', repeat: true });

    expect(selectedTitle()).toBe(titles[2]);
  });

  it('leaves the arrows to a focused button of the calendar', async () => {
    await show();
    const before = selectedTitle();
    const calendar = within(screen.getByRole('region', { name: 'Kalendár' }));
    const [day] = calendar.getAllByRole('button');
    day?.focus();
    ['ArrowDown', 'j'].forEach((key) => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key });
    });

    expect(document.activeElement).toBe(day);
    expect(selectedTitle()).toBe(before);
  });

  it('moves from the row of the left panel that opened it', async () => {
    await show();
    const before = selectedTitle();
    screen.getByRole('button', { name: /^Na rade/ }).focus();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowDown' });

    expect(selectedTitle()).not.toBe(before);
  });

  it('shows a run that finished again while the left panel was closed', async () => {
    await show();
    act(() => {
      useUiStore.setState({ leftUser: false });
    });
    fireEvent.doubleClick(rowTitled('Prvá') ?? document.body);
    expect(rowTitled('Prvá')).toBeUndefined();
    await publish([finished('Prvá', 0), ...RUNS.slice(1)]);

    await waitFor(() => {
      expect(rowTitled('Prvá')).toBeDefined();
    });
  });

  it('notices a new finish on another page with the left panel closed', async () => {
    await show();
    fireEvent.doubleClick(rowTitled('Prvá') ?? document.body);
    act(() => {
      useUiStore.setState({ leftUser: false, folder: INBOX });
    });
    await publish([{ ...finished('Prvá', 1), state: 'working' }, ...RUNS.slice(1)]);
    await publish([finished('Prvá', 0), ...RUNS.slice(1)]);
    act(() => {
      useUiStore.setState({ folder: NEXT });
    });

    await waitFor(() => {
      expect(rowTitled('Prvá')).toBeDefined();
    });
  });
});
