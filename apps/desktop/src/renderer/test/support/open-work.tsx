import type { AgentWorkRef } from '@relay/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import { resetWorkComposers } from '../../src/features/agent-work/composer/work-composer-store';
import { resetWorkMemory } from '../../src/features/agent-work/live/work-store';
import { resetPresses } from '../../src/features/agent-work/press/press-clock';
import { resetDecisions } from '../../src/features/agent-work/requests/decision-store';
import { resetRetries } from '../../src/features/agent-work/retry/retry-store';
import { resetSeries } from '../../src/features/agent-work/series/series-store';
import { forgetArrival } from '../../src/features/agent-work/series/show-run';
import { agentRunFolder } from '../../src/state/folders';
import { setUi } from '../../src/state/ui-store';
import type { AgentWorkBridgeStub } from './agent-work-bridge';
import { renderNext, type RenderNextOptions, resetNext } from './render-next';

const WORK_NOW = new Date('2026-12-29T12:00:00.000Z');

export const resetWork = (): void => {
  resetNext();
  resetWorkComposers();
  resetDecisions();
  resetWorkMemory();
  resetPresses();
  resetRetries();
  resetSeries();
  forgetArrival();
};

export const renderWith = (
  stub: AgentWorkBridgeStub,
  options: Omit<RenderNextOptions, 'bridge'> = {},
) => renderNext({ bridge: stub.bridge, now: () => WORK_NOW, ...options });

export const openWork = (ref: AgentWorkRef): void => {
  act(() => {
    setUi({ folder: agentRunFolder(ref) });
  });
};

export const conversation = (): HTMLElement => {
  const found = document.querySelector<HTMLElement>('.aw-conv');
  expect(found).not.toBeNull();
  return found ?? document.body;
};

export const inWork = () => within(conversation());

export const showWork = async (
  stub: AgentWorkBridgeStub,
  ref: AgentWorkRef,
  options: Omit<RenderNextOptions, 'bridge'> = {},
) => {
  const shown = renderWith(stub, options);
  openWork(ref);
  await screen.findByRole('feed');
  return shown;
};

export const field = (): HTMLTextAreaElement => {
  const found = conversation().querySelector('textarea');
  expect(found).not.toBeNull();
  return found ?? document.createElement('textarea');
};

export const sendButton = (): HTMLButtonElement => {
  const found = conversation().querySelector<HTMLButtonElement>('.cm-send');
  expect(found).not.toBeNull();
  return found ?? document.createElement('button');
};

export const settled = (): Promise<void> =>
  act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 30);
    });
  });

export const untilWatching = (stub: AgentWorkBridgeStub, refs: readonly AgentWorkRef[]) =>
  waitFor(() => {
    expect(stub.watching).toEqual(refs);
  });
