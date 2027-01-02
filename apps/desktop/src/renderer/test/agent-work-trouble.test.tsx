// @vitest-environment jsdom
import type { AgentWorkProblem, AgentWorkRef } from '@relay/shared';
import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { workComposerOf } from '../src/features/agent-work/composer/work-composer-store';
import { SOURCES } from '../src/state/folders';
import { setUi, useUiStore } from '../src/state/ui-store';
import { type AgentWorkBridgeStub, HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { click, typeInto } from './support/messenger';
import {
  field,
  inWork,
  openWork,
  renderWith,
  resetWork,
  sendButton,
  settled,
  showWork,
  untilWatching,
} from './support/open-work';
import {
  hermesDetail,
  OTHER_PAPERCLIP_TITLE,
  OTHER_PAPERCLIP_WORK,
  PAPERCLIP_TITLE,
  paperclipDetail,
  workMessage,
  workStub,
} from './support/work-fixture';

const TEXT = 'Ešte nedopísaná správa';

const report = (stub: AgentWorkBridgeStub, ref: AgentWorkRef, problem: AgentWorkProblem) => {
  act(() => {
    stub.publish(ref, { type: 'problem', problem });
  });
};

const button = (name: string) => inWork().getByRole('button', { name });

describe('trouble in an open run', () => {
  beforeEach(resetWork);
  afterEach(resetWork);

  it('waits for the run and then shows why it cannot be read', async () => {
    const { stub } = workStub();
    renderWith(stub);
    openWork(HERMES_WORK);
    await untilWatching(stub, [HERMES_WORK]);
    expect(inWork().getByText('Načítavam…')).toBeDefined();
    report(stub, HERMES_WORK, { code: 'offline', message: 'Server neodpovedá.' });
    expect(inWork().getByRole('alert').textContent).toContain('Rozhovor sa nedá načítať');

    stub.setDetail(hermesDetail());
    click(button('Skúsiť znova'));
    expect(await screen.findByRole('feed')).toBeDefined();
  });

  it('keeps the last known state while the source is offline and recovers by itself', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    typeInto(field(), TEXT);
    report(stub, PAPERCLIP_WORK, { code: 'offline', message: 'Sieť nejde.' });
    expect(inWork().getByText(/Vidíš posledný známy stav/)).toBeDefined();
    expect(screen.getByRole('feed')).toBeDefined();
    expect(sendButton().disabled).toBe(true);
    expect(button('Schváliť')).toHaveProperty('disabled', true);

    act(() => {
      stub.publish(PAPERCLIP_WORK, { type: 'recovered' });
    });
    expect(inWork().queryByText(/Vidíš posledný známy stav/)).toBeNull();
    expect(field().value).toBe(TEXT);
    expect(sendButton().disabled).toBe(false);
  });

  it('offers a way to sign in, keeps the text and reconnects after it', async () => {
    const { stub } = workStub(hermesDetail());
    await showWork(stub, HERMES_WORK);
    typeInto(field(), TEXT);
    report(stub, HERMES_WORK, { code: 'signInRequired', message: 'Prihlásenie vypršalo.' });
    expect(inWork().getByText(/Hermes čaká na prihlásenie/)).toBeDefined();
    expect(field().value).toBe(TEXT);
    expect(sendButton().disabled).toBe(true);
    click(button('Prihlásiť'));
    await waitFor(() => {
      expect(useUiStore.getState().overlay).not.toBeNull();
    });
    expect(stub.writes.reply).toEqual([]);
    expect(workComposerOf(HERMES_WORK).text).toBe(TEXT);
  });

  it('says that the run does not exist any more', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    report(stub, PAPERCLIP_WORK, { code: 'notFound', message: 'Možno ju niekto zmazal.' });
    expect(inWork().getByText('Úloha sa nenašla')).toBeDefined();
    expect(screen.queryByRole('feed')).toBeNull();
    expect(inWork().queryByRole('textbox')).toBeNull();
  });

  it('reads nothing from a hidden source', async () => {
    const { stub } = workStub(paperclipDetail());
    renderWith(stub, { hiddenSources: ['paperclip'] });
    openWork(PAPERCLIP_WORK);
    await settled();
    expect(stub.watching).toEqual([]);
    expect(stub.asked).toEqual([]);
    expect(screen.queryByRole('feed')).toBeNull();
    expect(screen.queryByText(PAPERCLIP_TITLE)).toBeNull();
  });

  it('closes the connection when its source gets hidden and never returns to it', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    typeInto(field(), TEXT);
    act(() => {
      setUi({ folder: SOURCES });
    });
    click(await screen.findByRole('button', { name: 'Skryť Paperclip' }));
    await screen.findByRole('button', { name: 'Zobraziť Paperclip' });
    openWork(PAPERCLIP_WORK);
    await settled();
    expect(stub.watching).toEqual([]);
    expect(screen.queryByRole('feed')).toBeNull();
    expect(workComposerOf(PAPERCLIP_WORK).text).toBe(TEXT);
    expect(stub.writes.reply).toEqual([]);
  });

  it('reads the run again once its connection changes', async () => {
    const { agents, stub } = workStub(hermesDetail());
    await showWork(stub, HERMES_WORK);
    report(stub, HERMES_WORK, { code: 'signInRequired', message: 'Prihlásenie vypršalo.' });
    expect(inWork().getByText(/Hermes čaká na prihlásenie/)).toBeDefined();
    agents.setStatus('hermes', 'signedOut');
    act(() => {
      agents.publish({ type: 'source.removed', source: 't3' });
    });
    await waitFor(() => {
      expect(inWork().queryByText(/Hermes čaká na prihlásenie/)).toBeNull();
    });
    expect(stub.watching).toEqual([HERMES_WORK]);
  });

  it('closes the connection of a run that was left and drops its late answers', async () => {
    const other = paperclipDetail({ ref: OTHER_PAPERCLIP_WORK, title: OTHER_PAPERCLIP_TITLE });
    const { stub } = workStub(paperclipDetail({ hasEarlier: false }), other);
    await showWork(stub, PAPERCLIP_WORK);
    openWork(OTHER_PAPERCLIP_WORK);
    await screen.findByRole('feed', { name: OTHER_PAPERCLIP_TITLE });
    expect(stub.watching).toEqual([OTHER_PAPERCLIP_WORK]);
    stub.setDetail(paperclipDetail({ entries: [workMessage({ id: 'neskorá odpoveď' })] }));
    await settled();
    expect(screen.queryByText('neskorá odpoveď')).toBeNull();
    expect(screen.getByRole('feed', { name: OTHER_PAPERCLIP_TITLE })).toBeDefined();
  });

  it('resumes a paused agent once and offers it again when it stays paused', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    expect(screen.getByText('Kým je agent pozastavený, na správu nezareaguje.')).toBeDefined();
    click(screen.getByRole('button', { name: 'Spustiť' }));
    await settled();
    expect(screen.getByRole('button', { name: 'Spúšťam…' })).toHaveProperty('disabled', true);
    expect(stub.writes.resumeAgent).toEqual([
      { ref: PAPERCLIP_WORK, sourceKey: 'paperclip-1', agentId: 'agent-1' },
    ]);

    act(() => {
      stub.setDetail(paperclipDetail());
    });
    expect(screen.getByRole('button', { name: 'Spustiť' })).toBeDefined();
    act(() => {
      stub.setDetail(
        paperclipDetail({
          agent: { id: 'agent-1', name: 'Analytik', state: 'ready', canResume: false },
        }),
      );
    });
    expect(screen.queryByRole('button', { name: 'Spustiť' })).toBeNull();
    expect(screen.queryByText(/na správu nezareaguje/)).toBeNull();
  });
});
