// @vitest-environment jsdom
import type { AgentWorkDetail, AgentWorkRef } from '@relay/shared';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAX_FINISHED_RETRIES, retriesKept } from '../src/features/agent-work/retry/retry-store';
import { PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click } from './support/messenger';
import { inWork, openWork, resetWork, settled, showWork } from './support/open-work';
import { heldAnswer } from './support/series-work';
import { paperclipDetail, workStub } from './support/work-fixture';

const failed = (input: Partial<AgentWorkDetail> = {}) =>
  paperclipDetail({
    state: 'failed',
    requests: [],
    retry: { key: 'retry-1', label: 'Skúsiť znova' },
    ...input,
  });

const taskOf = (number: number): AgentWorkRef => ({
  source: 'paperclip',
  companyId: '11111111-1111-4111-8111-111111111111',
  issueId: `55555555-5555-4555-8555-${String(number).padStart(12, '0')}`,
});

const showFailed = async () => {
  const { stub } = workStub(failed());
  await showWork(stub, PAPERCLIP_WORK);
  return stub;
};

const retry = () => inWork().getByRole('button', { name: 'Skúsiť znova' });

describe('trying a failed run again', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('asks for it once, also after a double click', async () => {
    const stub = await showFailed();
    const button = retry();
    fireEvent.click(button, { detail: 1 });
    fireEvent.click(button, { detail: 2 });
    fireEvent.click(button, { detail: 1 });
    await settled();
    expect(stub.writes.retry).toMatchObject([
      { ref: PAPERCLIP_WORK, sourceKey: 'paperclip-1', retryKey: 'retry-1' },
    ]);
    act(() => {
      stub.setDetail(paperclipDetail({ state: 'working', working: true, requests: [] }));
    });
    expect(inWork().queryByRole('region', { name: 'Neúspešný beh' })).toBeNull();
  });

  it('says a refusal once and lets the owner decide about another try', async () => {
    const stub = await showFailed();
    stub.failure = { code: 'conflict', message: 'Agent je pozastavený.' };
    click(retry());
    await settled();
    expect(inWork().getAllByText(/Agent je pozastavený\./)).toHaveLength(1);
    expect(stub.writes.retry).toHaveLength(1);
    stub.failure = null;
    click(retry());
    await settled();
    expect(stub.writes.retry).toHaveLength(2);
  });

  it('asks to check first when nobody confirmed it', async () => {
    const stub = await showFailed();
    stub.written = { status: 'uncertain', message: 'Spojenie spadlo.' };
    click(retry());
    await settled();
    expect(inWork().getByText('Neisté opakovanie.')).toBeDefined();
    expect(inWork().queryByRole('button', { name: 'Skúsiť znova' })).toBeNull();
    click(inWork().getByRole('button', { name: 'Skontrolovať' }));
    await settled();
    expect(retry()).toBeDefined();
    expect(stub.writes.retry).toHaveLength(1);
  });

  it('offers no other try while the source is silent', async () => {
    const stub = await showFailed();
    act(() => {
      stub.close(PAPERCLIP_WORK);
    });
    await screen.findAllByText(/Spojenie so zdrojom/);
    expect(inWork().queryByRole('region', { name: 'Neúspešný beh' })).toBeNull();
  });

  it('forgets what belonged to an offer that is gone', async () => {
    const stub = await showFailed();
    stub.failure = { code: 'conflict', message: 'Agent je pozastavený.' };
    click(retry());
    await settled();
    act(() => {
      stub.setDetail(paperclipDetail({ state: 'working', working: true, requests: [] }));
    });
    expect(retriesKept()).toBe(0);
    act(() => {
      stub.setDetail(failed());
    });
    expect(inWork().queryByText(/Agent je pozastavený\./)).toBeNull();
  });

  it('forgets what belonged to another setup of the source', async () => {
    const stub = await showFailed();
    stub.failure = { code: 'conflict', message: 'Agent je pozastavený.' };
    click(retry());
    await settled();
    act(() => {
      stub.setDetail({ ...failed(), sourceKey: 'paperclip-2' });
    });
    expect(inWork().queryByText(/Agent je pozastavený\./)).toBeNull();
    expect(retriesKept()).toBe(0);
  });

  it('puts nothing back when the answer comes after the offer is gone', async () => {
    const stub = await showFailed();
    const held = heldAnswer();
    stub.written = held.answer;
    click(retry());
    act(() => {
      stub.setDetail(paperclipDetail({ state: 'working', working: true, requests: [] }));
    });
    held.open();
    await settled();
    expect(retriesKept()).toBe(0);
  });

  it('remembers only the last refusals but every uncertain try', async () => {
    const tasks = Array.from({ length: MAX_FINISHED_RETRIES + 3 }, (_, index) => taskOf(index));
    const { stub } = workStub(failed(), ...tasks.map((ref) => failed({ ref })));
    stub.written = { status: 'uncertain', message: 'Spojenie spadlo.' };
    await showWork(stub, PAPERCLIP_WORK);
    click(retry());
    await settled();
    stub.failure = { code: 'conflict', message: 'Agent je pozastavený.' };
    for (const ref of tasks) {
      openWork(ref);
      await settled();
      click(retry());
      await settled();
      expect(inWork().getByText(/Agent je pozastavený\./)).toBeDefined();
    }
    expect(stub.writes.retry).toHaveLength(tasks.length + 1);
    expect(retriesKept()).toBe(MAX_FINISHED_RETRIES + 1);
    openWork(PAPERCLIP_WORK);
    await settled();
    expect(inWork().getByText('Neisté opakovanie.')).toBeDefined();
  });
});
