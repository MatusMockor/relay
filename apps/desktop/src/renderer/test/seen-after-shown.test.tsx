// @vitest-environment jsdom
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NEXT } from '../src/state/folders';
import { setUi } from '../src/state/ui-store';
import { agentRun, agentSnapshot } from './support/agent-bridge';
import type { AgentRun, AgentWorkDetail, AgentWorkRef } from '@relay/shared';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import {
  inWork,
  openWork,
  renderWith,
  resetWork,
  settled,
  untilWatching,
} from './support/open-work';
import { nextRows, rowTitled } from './support/render-next';
import {
  HERMES_TITLE,
  hermesDetail,
  PAPERCLIP_TITLE,
  paperclipDetail,
  workStep,
  workStub,
} from './support/work-fixture';

const OTHER = 'Druhý výsledok';

const FINISHED_AT = '2026-12-29T11:00:00.000Z';

const finished = (id: string, title: string): AgentRun =>
  agentRun({
    source: 'hermes',
    id,
    title,
    state: 'done',
    ending: 'finished',
    updatedAt: FINISHED_AT,
  });

const RESULT: AgentRun = { ...finished('default/session-1', HERMES_TITLE), work: HERMES_WORK };

const TASK_RUN: AgentRun = {
  ...RESULT,
  source: 'paperclip',
  id: 'company/run/run-1',
  title: PAPERCLIP_TITLE,
  startedAt: '2026-12-29T10:40:00.000Z',
  work: PAPERCLIP_WORK,
};

const overviewWith = (run: AgentRun, checkedAt = '2026-12-29T11:59:00.000Z') =>
  (['hermes', 'paperclip'] as const).map((source) =>
    agentSnapshot({
      source,
      checkedAt,
      runs: [run, finished('default/other', OTHER)].filter((item) => item.source === source),
    }),
  );

const openRun = async (run: AgentRun, work: AgentWorkRef) => {
  const { stub, agents } = workStub();
  agents.overview = overviewWith(run);
  renderWith(stub);
  await waitFor(() => {
    expect(rowTitled(OTHER)).toBeDefined();
  });
  openWork(work);
  await untilWatching(stub, [work]);
  return { stub, agents };
};

const showResults = async () => (await openRun(RESULT, HERMES_WORK)).stub;

const shown = async (run: AgentRun, detail: AgentWorkDetail) => {
  const opened = await openRun(run, detail.ref);
  act(() => {
    opened.stub.setDetail(detail);
  });
  await screen.findByRole('feed');
  return opened;
};

const finishedDetail = (patch: Partial<AgentWorkDetail> = {}): AgentWorkDetail =>
  hermesDetail({ state: 'done', ending: 'finished', updatedAt: FINISHED_AT, ...patch });

const backToNext = async () => {
  act(() => {
    setUi({ folder: NEXT });
  });
  await waitFor(() => {
    expect(nextRows().length).toBeGreaterThan(0);
    expect(rowTitled(OTHER)).toBeDefined();
  });
};

describe('a finished result', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('stays in Na rade when it could not be opened', async () => {
    const stub = await showResults();
    act(() => {
      stub.publish(HERMES_WORK, {
        type: 'problem',
        problem: { code: 'offline', message: 'Server neodpovedá.' },
      });
    });
    expect(inWork().getByRole('alert')).toBeDefined();
    await backToNext();

    expect(rowTitled(HERMES_TITLE)).toBeDefined();
  });

  it('leaves Na rade once it was really shown', async () => {
    const stub = await showResults();
    act(() => {
      stub.setDetail(finishedDetail());
    });
    await screen.findByRole('feed');
    await backToNext();

    expect(rowTitled(HERMES_TITLE)).toBeUndefined();
  });

  it('stays while a document covers the detail and leaves once the detail is shown', async () => {
    const stub = await showResults();
    stub.documents = { report: { title: 'Správa', markdown: 'Obsah správy', at: null } };
    act(() => {
      stub.setDetail(hermesDetail({ state: 'working', working: true }));
    });
    await screen.findByRole('feed');
    act(() => {
      setUi({ workDocument: 'report' });
    });
    await screen.findByText('Obsah správy');
    act(() => {
      stub.setDetail(finishedDetail());
    });
    await settled();
    await backToNext();
    expect(rowTitled(HERMES_TITLE)).toBeDefined();

    openWork(HERMES_WORK);
    await screen.findByText('Obsah správy');
    act(() => {
      setUi({ workDocument: null });
    });
    await settled();
    await backToNext();
    expect(rowTitled(HERMES_TITLE)).toBeUndefined();
  });

  it('stays when the overview knew the end before the opened detail', async () => {
    const { stub, agents } = await shown(
      { ...RESULT, state: 'working', ending: null, updatedAt: '2026-12-29T10:50:00.000Z' },
      hermesDetail({ state: 'working', working: true, updatedAt: '2026-12-29T10:50:00.000Z' }),
    );
    agents.overview = overviewWith(RESULT, '2026-12-29T12:00:00.000Z');
    act(() => {
      agents.overview.forEach((snapshot) => {
        agents.publish({ type: 'source.changed', snapshot });
      });
    });
    await settled();
    await backToNext();
    expect(rowTitled(HERMES_TITLE)).toBeDefined();

    openWork(HERMES_WORK);
    await untilWatching(stub, [HERMES_WORK]);
    act(() => {
      stub.setDetail(finishedDetail());
    });
    await screen.findByRole('feed');
    await backToNext();
    expect(rowTitled(HERMES_TITLE)).toBeUndefined();
  });

  it('stays when the opened detail shows the end of an older turn', async () => {
    await shown(RESULT, finishedDetail({ updatedAt: '2026-12-29T10:30:00.000Z' }));
    await backToNext();

    expect(rowTitled(HERMES_TITLE)).toBeDefined();
  });

  it.each([
    ['stays when a task was read before the run', '2026-12-29T10:20:00.000Z', true],
    ['leaves when a blocked task shows the ended run', '2026-12-29T10:40:00.000Z', false],
  ])('%s', async (_, at, stays) => {
    const entries = [workStep({ id: 'run:run-1', at })];
    await shown(
      TASK_RUN,
      paperclipDetail({ entries, requests: [], updatedAt: '2026-12-29T10:20:00.000Z' }),
    );
    await backToNext();

    expect(rowTitled(PAPERCLIP_TITLE) !== undefined).toBe(stays);
  });
});
