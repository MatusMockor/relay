// @vitest-environment jsdom
import type { AgentWorkRef } from '@relay/shared';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAX_REMEMBERED } from '../src/features/agent-work/live/work-memory';
import { AGENTS, SOURCES } from '../src/state/folders';
import { setUi } from '../src/state/ui-store';
import { type AgentWorkBridgeStub, HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { gate } from './support/gate';
import { DEFAULT_LIST_VIEWPORT, setListViewport } from './support/list-geometry';
import { click } from './support/messenger';
import { inWork, openWork, resetWork, sendButton, settled, showWork } from './support/open-work';
import { frames, sidePanel } from './support/work-places';
import {
  HERMES_TITLE,
  hermesDetail,
  PAPERCLIP_TITLE,
  paperclipDetail,
  workMessage,
  workStub,
} from './support/work-fixture';

const CHECKING = 'Overujem aktuálny stav…';
const VIEWPORT = 600;

const leave = () => {
  act(() => {
    setUi({ folder: AGENTS });
  });
};

const silent = (stub: AgentWorkBridgeStub) => {
  stub.holdDetails = true;
};

const conversationOf = (count: number) =>
  hermesDetail({
    state: 'working',
    working: true,
    stopKey: 'stop',
    requests: [{ kind: 'permission', id: 'permission-1', text: 'Spustiť?', command: 'ls' }],
    entries: Array.from({ length: count }, (_, index) =>
      workMessage({ id: `message-${String(index)}`, markdown: `Správa ${String(index)}` }),
    ),
  });

const sessionRef = (index: number): AgentWorkRef => ({
  source: 'hermes',
  profile: 'default',
  sessionId: `many-${String(index)}`,
});

describe('returning to an opened run', () => {
  beforeEach(() => {
    resetWork();
    setListViewport(VIEWPORT);
  });
  afterEach(() => {
    setListViewport(DEFAULT_LIST_VIEWPORT);
    resetWork();
  });

  it('shows the known run at once, read only until a fresh detail arrives', async () => {
    const { stub } = workStub(conversationOf(5));
    await showWork(stub, HERMES_WORK);
    act(() => {
      screen.getByRole('button', { name: 'Povoliť raz' }).focus();
    });
    leave();
    silent(stub);
    openWork(HERMES_WORK);
    expect(await screen.findByRole('feed', { name: HERMES_TITLE })).toBeDefined();
    expect(inWork().getByText(CHECKING)).toBeDefined();
    ['Povoliť raz', 'Zamietnuť', 'Zastaviť'].forEach((name) => {
      expect(inWork().getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(true);
    });
    expect(sendButton().disabled).toBe(true);

    act(() => {
      stub.holdDetails = false;
      stub.setDetail(conversationOf(6));
    });
    expect(inWork().queryByText(CHECKING)).toBeNull();
    ['Povoliť raz', 'Zamietnuť', 'Zastaviť'].forEach((name) => {
      expect(inWork().getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(false);
    });
  });

  it('keeps an old run read only while its source is offline', async () => {
    const { stub } = workStub(conversationOf(3));
    await showWork(stub, HERMES_WORK);
    leave();
    silent(stub);
    openWork(HERMES_WORK);
    await screen.findByRole('feed', { name: HERMES_TITLE });
    const publish = (event: Parameters<AgentWorkBridgeStub['publish']>[1]) => {
      act(() => {
        stub.publish(HERMES_WORK, event);
      });
    };
    publish({ type: 'problem', problem: { code: 'offline', message: 'Hermes neodpovedá.' } });
    expect(sidePanel().getByText(/^Staršie údaje z posledného čítania/)).toBeDefined();
    publish({ type: 'recovered' });
    expect(inWork().getByText(CHECKING)).toBeDefined();
    expect(inWork().getByRole<HTMLButtonElement>('button', { name: 'Povoliť raz' }).disabled).toBe(
      true,
    );
  });

  it('ignores an older page of the previous visit that fails after the return', async () => {
    const { stub } = workStub({ ...conversationOf(3), hasEarlier: true });
    const previous = gate();
    const current = gate();
    const empty = { entries: [], hasEarlier: false };
    stub.page = previous.wait().then(() => Promise.reject(new Error('Spojenie zlyhalo.')));
    await showWork(stub, HERMES_WORK);
    await waitFor(() => {
      expect(stub.before).toHaveLength(1);
    });
    leave();
    stub.page = current.wait().then(() => empty);
    openWork(HERMES_WORK);
    await waitFor(() => {
      expect(stub.before).toHaveLength(2);
    });
    await act(async () => {
      previous.open();
      await previous.wait();
    });
    await settled();
    expect(inWork().queryByRole('button', { name: 'Skúsiť znova' })).toBeNull();
    expect(screen.getByRole('feed').getAttribute('aria-busy')).toBe('true');
    await act(async () => {
      current.open();
      await current.wait();
    });
    await waitFor(() => {
      expect(screen.getByRole('feed').getAttribute('aria-busy')).toBe('false');
    });
  });

  it('forgets a run that no longer exists', async () => {
    const { stub } = workStub(conversationOf(3));
    await showWork(stub, HERMES_WORK);
    act(() => {
      stub.publish(HERMES_WORK, {
        type: 'problem',
        problem: { code: 'notFound', message: 'Rozhovor už neexistuje.' },
      });
    });
    leave();
    silent(stub);
    openWork(HERMES_WORK);
    await settled();
    expect(screen.queryByRole('feed')).toBeNull();
  });

  it('remembers only the last opened runs', async () => {
    const refs = Array.from({ length: MAX_REMEMBERED + 1 }, (_, index) => sessionRef(index));
    const { stub } = workStub(...refs.map((ref) => ({ ...conversationOf(2), ref })));
    await showWork(stub, refs[0] ?? HERMES_WORK);
    for (const ref of refs.slice(1)) {
      openWork(ref);
      await waitFor(() => {
        expect(inWork().queryByText('Načítavam…')).toBeNull();
      });
    }
    leave();
    silent(stub);
    openWork(refs[1] ?? HERMES_WORK);
    await settled();
    expect(screen.queryByRole('feed')).not.toBeNull();
    openWork(refs[0] ?? HERMES_WORK);
    await settled();
    expect(screen.queryByRole('feed')).toBeNull();
  });

  it('shows the oldest remembered run when it is opened from another one', async () => {
    const refs = Array.from({ length: MAX_REMEMBERED + 1 }, (_, index) => sessionRef(index));
    const { stub } = workStub(...refs.map((ref) => ({ ...conversationOf(2), ref })));
    await showWork(stub, refs[0] ?? HERMES_WORK);
    for (const ref of refs.slice(1)) {
      openWork(ref);
      await waitFor(() => {
        expect(inWork().queryByText('Načítavam…')).toBeNull();
      });
    }
    silent(stub);
    openWork(refs[0] ?? HERMES_WORK);
    await settled();
    expect(screen.queryByRole('feed')).not.toBeNull();
    expect(inWork().getByText(CHECKING)).toBeDefined();
  });

  it('forgets the runs of a source after signing out and after a change of its address', async () => {
    const { stub, agents } = workStub(conversationOf(3), paperclipDetail());
    await showWork(stub, HERMES_WORK);
    openWork(PAPERCLIP_WORK);
    await screen.findByRole('feed', { name: PAPERCLIP_TITLE });
    leave();
    silent(stub);
    agents.setup = {
      ...agents.setup,
      signIn: { ...agents.setup.signIn, hermes: { status: 'signedOut', expiresAt: null } },
    };
    act(() => {
      agents.publish({ type: 'reset' });
    });
    await frames();
    openWork(HERMES_WORK);
    await settled();
    expect(screen.queryByRole('feed')).toBeNull();
    openWork(PAPERCLIP_WORK);
    await settled();
    expect(screen.queryByRole('feed')).not.toBeNull();

    leave();
    agents.setup = {
      ...agents.setup,
      config: {
        ...agents.setup.config,
        paperclip: {
          connection: { kind: 'direct', baseUrl: 'https://other.example.test' },
          webUrl: null,
        },
      },
    };
    act(() => {
      agents.publish({ type: 'reset' });
    });
    await frames();
    openWork(PAPERCLIP_WORK);
    await settled();
    expect(screen.queryByRole('feed')).toBeNull();
  });

  it('forgets the runs of a source that was hidden', async () => {
    const { stub } = workStub(conversationOf(3));
    await showWork(stub, HERMES_WORK);
    act(() => {
      setUi({ folder: SOURCES });
    });
    click(await screen.findByRole('button', { name: 'Skryť Hermes' }));
    click(await screen.findByRole('button', { name: 'Zobraziť Hermes' }));
    await screen.findByRole('button', { name: 'Skryť Hermes' });
    silent(stub);
    openWork(HERMES_WORK);
    await settled();
    expect(screen.queryByRole('feed')).toBeNull();
  });
});
