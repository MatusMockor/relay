// @vitest-environment jsdom
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NEXT } from '../src/state/folders';
import { setUi } from '../src/state/ui-store';
import { agentRun, agentSnapshot } from './support/agent-bridge';
import { HERMES_WORK } from './support/agent-work-bridge';
import { inWork, openWork, renderWith, resetWork, untilWatching } from './support/open-work';
import { nextRows, rowTitled } from './support/render-next';
import { HERMES_TITLE, hermesDetail, workStub } from './support/work-fixture';

const OTHER = 'Druhý výsledok';

const finished = (id: string, title: string) =>
  agentRun({
    source: 'hermes',
    id,
    title,
    state: 'done',
    ending: 'finished',
    updatedAt: '2026-12-29T11:00:00.000Z',
  });

const showResults = async () => {
  const { stub, agents } = workStub();
  agents.overview = [
    agentSnapshot({
      source: 'hermes',
      checkedAt: '2026-12-29T11:59:00.000Z',
      runs: [
        { ...finished('default/session-1', HERMES_TITLE), work: HERMES_WORK },
        finished('default/other', OTHER),
      ],
    }),
  ];
  renderWith(stub);
  await waitFor(() => {
    expect(rowTitled(HERMES_TITLE)).toBeDefined();
  });
  openWork(HERMES_WORK);
  await untilWatching(stub, [HERMES_WORK]);
  return stub;
};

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
      stub.setDetail(hermesDetail());
    });
    await screen.findByRole('feed');
    await backToNext();

    expect(rowTitled(HERMES_TITLE)).toBeUndefined();
  });
});
