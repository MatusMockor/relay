import {
  type AgentWorkDetail,
  type AgentWorkEvent,
  type AgentWorkRef,
  withAgentWorkEntry,
} from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AgentOverviewWorld, expectOk } from './support/agent-overview-world';

const KEY = '7d1f0a52-58c2-4a0b-9d3b-0a4f6f0f1a11';
const HERMES_REF = { source: 'hermes', profile: 'work', sessionId: 'live' } as const;
const DONE = { status: 'done', value: null };

const applied = (detail: AgentWorkDetail | null, event: AgentWorkEvent) => {
  if (event.type === 'detail') {
    return event.detail;
  }
  return event.type === 'entry' && detail !== null
    ? { ...detail, entries: withAgentWorkEntry(detail.entries, event.entry) }
    : detail;
};

describe('work with agents through the real sources', () => {
  let world: AgentOverviewWorld;

  beforeEach(async () => {
    world = await AgentOverviewWorld.start();
    await world.hide([]);
    await world.configure(world.configChange('hermes'));
    await world.configure({
      source: 'paperclip',
      config: { connection: { kind: 'direct', baseUrl: world.paperclip.url }, webUrl: null },
    });
    expectOk(await world.signIn('hermes'));
  });

  afterEach(async () => {
    await world.close();
  });

  const watch = (ref: AgentWorkRef) => {
    const events: AgentWorkEvent[] = [];
    const ends: string[] = [];
    world.bridge.subscribe(
      'local.agentWork.watch',
      {
        onEvent: (event) => events.push(event),
        onEnd: () => ends.push('end'),
        onError: ({ message }) => ends.push(message),
      },
      ref,
    );
    const texts = () =>
      (events.reduce(applied, null)?.entries ?? []).flatMap((entry) =>
        entry.kind === 'message' ? [entry.markdown] : [],
      );
    const shown = async (): Promise<AgentWorkDetail> => {
      await expect.poll(() => events.reduce(applied, null)).not.toBeNull();
      return events.reduce(applied, null) as AgentWorkDetail;
    };
    return { events, ends, texts, shown };
  };

  const reply = async (
    { ref, sourceKey, replyKey }: AgentWorkDetail,
    text: string,
    repeated = false,
  ) =>
    expectOk(
      await world.bridge.invoke('local.agentWork.reply', {
        ref,
        sourceKey,
        replyKey,
        text,
        files: [],
        requestKey: KEY,
        repeated,
      }),
    );

  const conversation = () =>
    world.hermes.gateway.add({
      id: 'live',
      profile: 'work',
      isLive: true,
      rows: [{ role: 'user', text: 'Začni' }],
    });

  const task = () => {
    const issue = world.paperclip.board.addIssue();
    const { companyId, id } = issue;
    return { issue, ref: { source: 'paperclip', companyId, issueId: id } as const };
  };

  it('follows a Hermes conversation, sends one reply and closes it with the source', async () => {
    const live = conversation();
    const open = watch(HERMES_REF);
    await expect.poll(open.texts).toEqual(['Začni']);
    expect(await reply(await open.shown(), 'Pokračuj')).toEqual(DONE);
    expect(await reply(await open.shown(), 'Pokračuj')).toEqual(DONE);
    await expect.poll(open.texts).toEqual(['Začni', 'Pokračuj']);
    expect(world.hermes.calls.filter(({ method }) => method === 'prompt.submit')).toHaveLength(1);

    await world.hide(['hermes']);
    await expect.poll(() => open.ends).toEqual(['end']);
    await expect.poll(() => live.viewers.size).toBe(0);
  });

  it('follows a Paperclip task and sends one comment', async () => {
    const { issue, ref } = task();
    world.paperclip.board.addComment(issue.id, 'Mám prvý návrh.');
    const open = watch(ref);
    await expect.poll(open.texts).toContain('Mám prvý návrh.');
    expect(await reply(await open.shown(), 'Pokračuj')).toEqual(DONE);
    expect(await reply(await open.shown(), 'Pokračuj')).toEqual(DONE);
    await expect.poll(open.texts).toContain('Pokračuj');
    expect(world.paperclip.board.comments).toHaveLength(2);

    await world.hide(['paperclip']);
    await expect.poll(() => open.ends).toEqual(['end']);
  });

  it('finds a reply of an earlier run of Relay under many newer comments', async () => {
    const { issue, ref } = task();
    const { board } = world.paperclip;
    board.addComment(issue.id, 'Pokračuj', { clientRequestId: KEY });
    Array.from({ length: 120 }, (_, index) => board.addComment(issue.id, `Krok ${String(index)}`));
    issue.status = 'done';
    expect(await reply(await watch(ref).shown(), 'Pokračuj', true)).toEqual(DONE);
    expect(issue.status).toBe('done');
    expect(board.wakes).toEqual([]);
  });

  it('says that a stop without an answer is not certain', async () => {
    conversation().startTurn();
    world.hermes.gateway.loseReplyTo('session.interrupt');
    const { issue, ref } = task();
    world.paperclip.board.addRun(issue.id, { status: 'running' });
    world.paperclip.tasks.loseNext({ method: 'POST', path: /cancel$/, isProcessed: false });

    const uncertain = { ok: false, error: { delivery: 'uncertain' } };
    const stop = async (input: AgentWorkRef) => {
      const { stopKey } = await watch(input).shown();
      return world.bridge.invoke('local.agentWork.stop', { ref: input, stopKey: stopKey ?? '' });
    };
    expect(await stop(HERMES_REF)).toMatchObject(uncertain);
    expect(await stop(ref)).toMatchObject(uncertain);
  });

  it('shows the current state after a stop of work that is already over', async () => {
    const live = conversation();
    live.startTurn();
    const open = watch(HERMES_REF);
    const { stopKey } = await open.shown();
    live.finishTurn('Hotovo');
    live.startTurn();
    const before = open.events.length;
    expect(
      await world.bridge.invoke('local.agentWork.stop', {
        ref: HERMES_REF,
        stopKey: stopKey ?? '',
      }),
    ).toMatchObject({ ok: false, error: { code: 'conflict' } });
    expect(world.hermes.gateway.interrupts).toEqual([]);
    await expect.poll(() => open.events.length).toBeGreaterThan(before);
    await expect
      .poll(async () => (await open.shown()).stopKey)
      .toMatch(new RegExp(`\\.${String(live.generation)}$`));
  });

  it('offers where new work can start', async () => {
    expect(expectOk(await world.bridge.invoke('local.agentWork.targets'))).toMatchObject({
      hermes: [{ profile: 'work' }],
      paperclip: [{ name: 'Acme Demo', agents: [{ name: 'Robin' }, { name: 'Alex' }] }],
    });
  });

  it('asks once for a conversation that does not exist', async () => {
    const open = watch({ ...HERMES_REF, sessionId: 'missing' });
    await expect
      .poll(() => open.events)
      .toMatchObject([{ type: 'problem', problem: { code: 'notFound' } }]);
    const asked = () =>
      world.hermes.calls.filter(({ params }) => params.session_id === 'missing').length;
    const before = asked();
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    expect(asked()).toBe(before);
  });
});
