// @vitest-environment jsdom
import type { AgentWorkRequest } from '@relay/shared';
import { act, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAgentWorkClient } from '../src/features/agent-work/agent-work-client';
import { WorkWatcher } from '../src/features/agent-work/live/work-watcher';
import { DECIDED_REREAD_MS } from '../src/features/agent-work/requests/decide';
import { type AgentWorkBridgeStub, HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click } from './support/messenger';
import { inWork, openWork, resetWork, settled, showWork } from './support/open-work';
import { hermesDetail, paperclipDetail, workStub } from './support/work-fixture';

const COMMAND = `tar -czf zaloha.tar.gz ${'priecinok '.repeat(20)}&& rm -r docasne`;
const PERMISSION: AgentWorkRequest = {
  kind: 'permission',
  id: 'permission-1',
  text: 'spustiť príkaz',
  command: COMMAND,
};
const LABEL = 'Žiadosť o povolenie';

const waiting = () => hermesDetail({ requests: [PERMISSION] });
const bar = (name = LABEL) => within(inWork().getByRole('region', { name }));
const button = (name: string) => bar().getByRole('button', { name });
const buttons = () =>
  bar()
    .getAllByRole('button')
    .map(({ textContent }) => textContent);

const decideUnsure = async (stub: AgentWorkBridgeStub, act: string) => {
  stub.written = { status: 'uncertain', message: 'Spojenie spadlo.' };
  await showWork(stub, HERMES_WORK);
  click(button(act));
  await settled();
};

const checkAndRepeat = async () => {
  click(button('Skontrolovať'));
  await waitFor(() => {
    expect(button('Poslať znova')).toBeDefined();
  });
  click(button('Poslať znova'));
  await settled();
};

describe('a decision nobody confirmed', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it.each(['Povoliť raz', 'Zamietnuť'])(
    'shows the whole command and the intended act %s next to the repeat',
    async (act) => {
      const { stub } = workStub(waiting());
      await decideUnsure(stub, act);
      expect(buttons()).toEqual(['Rozhodnúť nanovo', 'Skontrolovať']);
      click(button('Skontrolovať'));
      await waitFor(() => {
        expect(buttons()).toEqual(['Rozhodnúť nanovo', 'Poslať znova']);
      });
      expect(bar().getByLabelText('Príkaz').textContent).toBe(COMMAND);
      expect(bar().getByText(`Neisté rozhodnutie: ${act}.`)).toBeDefined();
      expect(stub.writes.decide).toHaveLength(1);
    },
  );

  it('stays uncertain under the same key when the repeat is refused', async () => {
    const { stub } = workStub(waiting());
    await decideUnsure(stub, 'Povoliť raz');
    stub.failure = { code: 'conflict', message: 'Hermes je zaneprázdnený.' };
    await checkAndRepeat();
    expect(bar().getByText(/Opakovanie neprešlo: Hermes je zaneprázdnený\./)).toBeDefined();
    expect(buttons()).toEqual(['Rozhodnúť nanovo', 'Skontrolovať']);

    stub.failure = null;
    stub.written = { status: 'done', value: null };
    await checkAndRepeat();
    expect(bar().getByText('Odoslané')).toBeDefined();
    const sent = stub.writes.decide.map(({ requestKey, decision }) => [requestKey, decision.kind]);
    expect(sent).toHaveLength(3);
    expect(new Set(sent.map((one) => one.join())).size).toBe(1);
    expect(stub.writes.decide.map(({ repeated }) => repeated)).toEqual([false, true, true]);
  });

  it('offers no new decision before the source answers again', async () => {
    const { stub } = workStub(waiting());
    await decideUnsure(stub, 'Povoliť raz');
    expect(button('Rozhodnúť nanovo')).toHaveProperty('disabled', false);
    act(() => {
      stub.publish(HERMES_WORK, {
        type: 'problem',
        problem: { code: 'offline', message: 'Hermes neodpovedá.' },
      });
    });
    expect(button('Rozhodnúť nanovo')).toHaveProperty('disabled', true);
    click(button('Rozhodnúť nanovo'));
    await settled();
    expect(buttons()).toEqual(['Rozhodnúť nanovo', 'Skontrolovať']);
    expect(stub.writes.decide).toHaveLength(1);

    act(() => {
      stub.setDetail(waiting());
    });
    click(button('Rozhodnúť nanovo'));
    expect(buttons()).toEqual(['Zamietnuť', 'Povoliť raz']);
    await settled();
    expect(stub.writes.decide).toHaveLength(1);
  });

  it('names the chosen answers of a question', async () => {
    const { stub } = workStub(
      hermesDetail({
        requests: [
          {
            kind: 'question',
            id: 'question-1',
            text: 'Kam to uložiť?',
            options: [{ id: '0', label: 'Do archívu' }],
            allowsText: false,
            multiple: false,
          },
        ],
      }),
    );
    stub.written = { status: 'uncertain', message: 'Spojenie spadlo.' };
    await showWork(stub, HERMES_WORK);
    click(bar('Otázka').getByRole('radio', { name: 'Do archívu' }));
    click(bar('Otázka').getByRole('button', { name: 'Odpovedať' }));
    await settled();
    expect(bar('Otázka').getByText('Neisté rozhodnutie: Odpovedať „Do archívu“.')).toBeDefined();
  });

  it('is not forgotten when the request disappears and comes back', async () => {
    const { stub } = workStub(waiting());
    await decideUnsure(stub, 'Povoliť raz');
    act(() => {
      stub.setDetail(hermesDetail());
    });
    expect(bar('Neisté rozhodnutie').getByText(/Povoliť raz/)).toBeDefined();
    act(() => {
      stub.setDetail(waiting());
    });
    expect(buttons()).toEqual(['Rozhodnúť nanovo', 'Skontrolovať']);
    act(() => {
      stub.setDetail(hermesDetail());
    });
    click(bar('Neisté rozhodnutie').getByRole('button', { name: 'Rozumiem' }));
    expect(inWork().queryByRole('region', { name: 'Čaká na teba' })).toBeNull();
  });
});

const pass = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('the check after a decision', () => {
  beforeEach(resetWork);
  afterEach(() => {
    vi.useRealTimers();
    resetWork();
  });

  const allow = async () => {
    const { stub } = workStub(waiting(), paperclipDetail());
    await showWork(stub, HERMES_WORK);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    click(button('Povoliť raz'));
    await pass(50);
    expect(bar().getByText('Odoslané')).toBeDefined();
    return stub;
  };

  it('offers a request again when it still waits', async () => {
    await allow();
    await pass(DECIDED_REREAD_MS + 50);
    expect(button('Povoliť raz')).toHaveProperty('disabled', false);
  });

  it('is cancelled when the run is left and planned again after the return', async () => {
    const stub = await allow();
    openWork(PAPERCLIP_WORK);
    await pass(DECIDED_REREAD_MS * 2);
    expect(stub.watching).toEqual([PAPERCLIP_WORK]);

    openWork(HERMES_WORK);
    await pass(50);
    expect(button('Povoliť raz')).toHaveProperty('disabled', true);
    await pass(DECIDED_REREAD_MS + 50);
    expect(button('Povoliť raz')).toHaveProperty('disabled', false);
    expect(stub.watching).toEqual([HERMES_WORK]);
  });

  it('never subscribes through a stopped watcher', async () => {
    const { stub } = workStub(waiting());
    const watcher = new WorkWatcher(createAgentWorkClient(stub.bridge), HERMES_WORK);
    watcher.start();
    expect(stub.watching).toEqual([HERMES_WORK]);
    watcher.stop();
    watcher.restart();
    expect(stub.watching).toEqual([]);
    expect(await watcher.reread()).toBeNull();
    expect(stub.watching).toEqual([]);
    watcher.start();
    expect(stub.watching).toEqual([HERMES_WORK]);
    watcher.stop();
  });
});
