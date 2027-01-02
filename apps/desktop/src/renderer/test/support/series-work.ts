import type {
  AgentRun,
  AgentWorkDetail,
  AgentWorkRef,
  AgentWorkRequest,
  AgentWorkWrite,
} from '@relay/shared';
import { act, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import { SETTLE_MS } from '../../src/features/agent-work/press/SettledPresses';
import { startSeries } from '../../src/features/agent-work/series/series-store';
import { agentRun, agentSnapshot, type AgentBridgeStub } from './agent-bridge';
import { HERMES_WORK, PAPERCLIP_WORK } from './agent-work-bridge';
import { gate } from './gate';
import { inWork, renderWith } from './open-work';
import type { RenderNextOptions } from './render-next';
import { hermesDetail, OTHER_PAPERCLIP_WORK, paperclipDetail, workStub } from './work-fixture';

export const COFFEE = 'Porovnanie kávy';
export const ROOM = 'Výber miestnosti';
export const CHAT = 'Zálohovanie fotiek';
export const CODE = 'Úprava formulára';
export const LATE = 'Nový dopyt';

export const LATE_WORK: AgentWorkRef = {
  source: 'paperclip',
  companyId: '11111111-1111-4111-8111-111111111111',
  issueId: '44444444-4444-4444-8444-444444444444',
};

const runOf = (title: string, work: AgentWorkRef, at: string): AgentRun =>
  agentRun({
    source: work.source,
    id: title,
    title,
    state: 'needsMe',
    updatedAt: `2026-12-29T${at}:00.000Z`,
    work,
  });

export const COFFEE_RUN = runOf(COFFEE, PAPERCLIP_WORK, '11:00');
export const CHAT_RUN = runOf(CHAT, HERMES_WORK, '10:30');
export const ROOM_RUN = runOf(ROOM, OTHER_PAPERCLIP_WORK, '10:00');
export const LATE_RUN = runOf(LATE, LATE_WORK, '11:30');
export const CODE_RUN = agentRun({
  source: 't3',
  id: 'thread-1',
  title: CODE,
  state: 'needsMe',
  updatedAt: '2026-12-29T09:00:00.000Z',
});

export const PERMISSION: AgentWorkRequest = {
  kind: 'permission',
  id: 'permission-1',
  text: 'spustiť príkaz',
  command: 'ls',
};

export const coffee = (input: Partial<AgentWorkDetail> = {}) =>
  paperclipDetail({ title: COFFEE, ...input });
export const room = (input: Partial<AgentWorkDetail> = {}) =>
  paperclipDetail({
    ref: OTHER_PAPERCLIP_WORK,
    title: ROOM,
    requests: [{ kind: 'review', id: 'review-2' }],
    ...input,
  });
export const chat = (input: Partial<AgentWorkDetail> = {}) =>
  hermesDetail({ title: CHAT, requests: [PERMISSION], ...input });
export const late = (input: Partial<AgentWorkDetail> = {}) =>
  paperclipDetail({
    ref: LATE_WORK,
    title: LATE,
    requests: [{ kind: 'review', id: 'review-3' }],
    ...input,
  });

const SOURCES = ['t3', 'hermes', 'paperclip'] as const;

export const showRuns = (agents: AgentBridgeStub, runs: readonly AgentRun[]): void => {
  agents.overview = SOURCES.map((source) =>
    agentSnapshot({ source, runs: runs.filter((run) => run.source === source) }),
  );
};

export const changeRuns = (agents: AgentBridgeStub, runs: readonly AgentRun[]): void => {
  showRuns(agents, runs);
  act(() => {
    agents.overview.forEach((snapshot) => {
      agents.publish({ type: 'source.changed', snapshot });
    });
  });
};

export const isDone = (run: AgentRun): AgentRun => ({ ...run, state: 'done' });

export const seriesBar = () =>
  within(screen.getByRole('group', { name: 'Vybavovanie čakajúcich' }));
export const isSeriesShown = () =>
  screen.queryByRole('group', { name: 'Vybavovanie čakajúcich' }) !== null;

export const isOpened = async (title: string): Promise<void> => {
  await waitFor(() => {
    expect(inWork().getByRole('heading', { level: 2 }).textContent).toBe(title);
  });
};

export const isReady = async (title: string): Promise<void> => {
  await isOpened(title);
  await waitFor(() => {
    expect(inWork().getByRole('feed')).toBeDefined();
    expect(document.querySelector('.aw-conv [aria-disabled="true"]')).toBeNull();
  });
};

export const afterSettling = (): Promise<void> =>
  act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, SETTLE_MS + 60);
    });
  });

export const actButton = (name: string): HTMLElement => inWork().getByRole('button', { name });

export const beginSeries = (runs: readonly AgentRun[]): void => {
  act(() => {
    startSeries(runs);
  });
};

export const inSeries = async (
  runs: readonly AgentRun[],
  details: readonly AgentWorkDetail[] = [coffee(), chat(), room()],
  options: Omit<RenderNextOptions, 'bridge'> = {},
) => {
  const { agents, stub } = workStub(...details);
  showRuns(agents, runs);
  const shown = renderWith(stub, options);
  await screen.findByRole('region', { name: 'Na rade' });
  await waitFor(() => {
    expect(screen.getAllByText(runs[0]?.title ?? '').length).toBeGreaterThan(0);
  });
  beginSeries(runs);
  return { agents, stub, ...shown };
};

export const heldAnswer = (write: AgentWorkWrite<null> = { status: 'done', value: null }) => {
  const held = gate();
  return { answer: held.wait().then(() => write), open: held.open };
};
