// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../src/state/ui-store';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { COMPANY, WRITER } from './support/new-work';
import { resetWork, showWork } from './support/open-work';
import { hermesDetail, paperclipDetail, workStub } from './support/work-fixture';

const AGENT = { id: WRITER, name: 'Redaktor', state: 'paused', canResume: true } as const;
const NEXT_TASK = 'Ďalšia úloha pre tohto agenta';

beforeEach(resetWork);
afterEach(resetWork);

describe('new work from an opened run', () => {
  it('starts the next conversation in the profile of the open one', async () => {
    const ref = { ...HERMES_WORK, profile: 'vyskum' } as const;
    const { stub } = workStub(hermesDetail({ ref }));
    await showWork(stub, ref);
    fireEvent.click(await screen.findByRole('button', { name: 'Nový rozhovor' }));

    expect(useUiStore.getState().overlay).toEqual({
      kind: 'newWork',
      source: 'hermes',
      profile: 'vyskum',
    });
  });

  it('gives the next task to the agent of the open one', async () => {
    const { stub } = workStub(paperclipDetail({ agent: AGENT }));
    await showWork(stub, PAPERCLIP_WORK);
    fireEvent.click(await screen.findByRole('button', { name: NEXT_TASK }));

    expect(useUiStore.getState().overlay).toEqual({
      kind: 'newWork',
      source: 'paperclip',
      companyId: COMPANY,
      agentId: WRITER,
    });
    expect(stub.writes.start).toEqual([]);
  });

  it('does not offer a task for an agent that is not available', async () => {
    const { stub } = workStub(
      paperclipDetail({ agent: { ...AGENT, state: 'unavailable', canResume: false } }),
    );
    await showWork(stub, PAPERCLIP_WORK);
    await screen.findByText('Nedostupný');

    expect(screen.queryByRole('button', { name: NEXT_TASK })).toBeNull();
  });
});
