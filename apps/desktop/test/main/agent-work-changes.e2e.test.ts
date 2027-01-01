import { AgentWorkError } from '@relay/agent-overview';
import type { AgentWorkDetail, AgentWorkEvent, AgentWorkWrite } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expectOk } from './support/agent-overview-world';
import { AgentWorkWorld, UNREACHABLE } from './support/agent-work-world';
import {
  HERMES_REF,
  PAPERCLIP_REF,
  type StubConnection,
  workDetail,
} from './support/stub-agent-work';

const KEY = '33333333-3333-4333-8333-333333333333';
const DONE: AgentWorkWrite<null> = { status: 'done', value: null };
const CHANGED = { ok: false, error: { code: 'conflict' } };
const changed = () => Promise.reject(new AgentWorkError('changed', 'Agent to medzitým dokončil.'));

describe('writes after a change of what the owner saw', () => {
  let world: AgentWorkWorld;

  beforeEach(async () => {
    world = await AgentWorkWorld.start();
  });

  afterEach(async () => {
    await world.close();
  });

  const reply = (replyKey = world.key('paperclip', 'open')) =>
    world.bridge.invoke('local.agentWork.reply', {
      ref: PAPERCLIP_REF,
      replyKey,
      text: 'Pokračuj.',
      files: [],
      requestKey: KEY,
    });

  const resume = () =>
    world.bridge.invoke('local.agentWork.resumeAgent', { ref: PAPERCLIP_REF, agentId: 'a-1' });

  const actsOn = ({ replyKey, stopKey, requests }: AgentWorkDetail) => [
    reply(replyKey),
    world.bridge.invoke('local.agentWork.decide', {
      ref: PAPERCLIP_REF,
      requestId: requests[0]?.id ?? '',
      decision: { kind: 'approve' },
      requestKey: '44444444-4444-4444-8444-444444444444',
    }),
    world.bridge.invoke('local.agentWork.stop', { ref: PAPERCLIP_REF, stopKey: stopKey ?? '' }),
  ];

  const shownBy = (viewer: ReturnType<AgentWorkWorld['watch']>, index: number): AgentWorkDetail => {
    const event = viewer.events[index];
    expect(event).toMatchObject({ type: 'detail' });
    return (event as Extract<AgentWorkEvent, { type: 'detail' }>).detail;
  };

  const written = () => {
    const { replies, decisions, stops, resumed } = world.paperclip;
    return [replies, decisions, stops, resumed].map(({ length }) => length);
  };

  const connected = async (count: number): Promise<StubConnection> => {
    await expect.poll(() => world.paperclip.connections.length).toBe(count);
    return world.paperclip.connections[count - 1] as StubConnection;
  };

  it('sends nothing to a new server from a run shown by the previous one', async () => {
    const detail = {
      ...workDetail(PAPERCLIP_REF),
      requests: [{ kind: 'review' as const, id: 'review-1' }],
    };
    const viewer = world.watch(PAPERCLIP_REF);
    (await connected(1)).emit({ type: 'detail', detail });
    await expect.poll(() => viewer.events.length).toBe(1);
    await world.move('paperclip');
    expect(await resume()).toMatchObject(CHANGED);

    await expect.poll(() => world.paperclip.live.length).toBe(1);
    world.paperclip.live[0]?.emit({ type: 'detail', detail });
    await expect.poll(() => viewer.events.length).toBe(2);
    (await Promise.all(actsOn(shownBy(viewer, 0)))).forEach((result) => {
      expect(result).toMatchObject(CHANGED);
    });
    expect(written()).toEqual([0, 0, 0, 0]);

    await expect.poll(() => world.paperclip.live.length).toBe(1);
    world.paperclip.live[0]?.emit({ type: 'detail', detail });
    await expect.poll(() => viewer.events.length).toBe(3);
    (await Promise.all([...actsOn(shownBy(viewer, 2)), resume()])).forEach((result) => {
      expect(result).toMatchObject({ ok: true });
    });
    expect(written()).toEqual([1, 1, 1, 1]);
    expect(world.paperclip.replies).toMatchObject([{ replyKey: 'open' }]);
    expect(world.paperclip.decisions).toMatchObject([{ requestId: 'review-1' }]);
    expect(world.paperclip.stops).toMatchObject([{ stopKey: 'run-1' }]);
  });

  it('refuses a key that no shown run gave', async () => {
    expect(await reply('open')).toMatchObject(CHANGED);
    expect(written()).toEqual([0, 0, 0, 0]);
  });

  it('keeps an uncertain write with the server it was sent to', async () => {
    world.paperclip.onReply = () => Promise.resolve({ status: 'uncertain', message: 'Neprišlo.' });
    expectOk(await reply());
    await world.move('paperclip');
    world.paperclip.onReply = () => Promise.resolve(DONE);
    const viewer = world.watch(PAPERCLIP_REF);
    (await connected(1)).emit({ type: 'detail', detail: workDetail(PAPERCLIP_REF) });
    await expect.poll(() => viewer.events.length).toBe(1);
    expect(await reply(shownBy(viewer, 0).replyKey)).toMatchObject({
      error: { message: expect.stringContaining('predošlému nastaveniu') as string },
    });
    expect(written()).toEqual([1, 0, 0, 0]);

    await world.move('paperclip', UNREACHABLE);
    expect(expectOk(await reply())).toEqual(DONE);
    expect(written()).toEqual([2, 0, 0, 0]);
  });

  it('starts new work only where its target was offered', async () => {
    const start = (sourceKey?: string) =>
      world.bridge.invoke('local.agentWork.start', {
        work: { source: 'hermes', profile: 'default', text: 'Zhrň podklady.', files: [] },
        requestKey: KEY,
        ...(sourceKey === undefined ? {} : { sourceKey }),
      });
    const offered = async () =>
      expectOk(await world.bridge.invoke('local.agentWork.targets')).sourceKeys?.hermes;
    const previous = await offered();
    await world.move('hermes');
    expect(await start()).toMatchObject(CHANGED);

    const current = await offered();
    expect(await start(previous)).toMatchObject(CHANGED);
    expect(world.hermes.starts).toEqual([]);
    expect(expectOk(await start(current))).toEqual({ status: 'done', value: HERMES_REF });
  });

  it('shows the run again when the source refuses an outdated act', async () => {
    const viewer = world.watch(PAPERCLIP_REF);
    const first = await connected(1);
    first.emit({ type: 'detail', detail: workDetail(PAPERCLIP_REF) });
    world.paperclip.onReply = changed;
    expect(await reply()).toEqual({
      ok: false,
      error: { code: 'conflict', message: 'Agent to medzitým dokončil.' },
    });

    (await connected(2)).emit({ type: 'detail', detail: workDetail(PAPERCLIP_REF, 'Hotová') });
    await expect.poll(() => viewer.events.length).toBe(2);
    expect(viewer.events.map(({ type }) => type)).toEqual(['detail', 'detail']);
    expect(first.signal.aborted).toBe(true);
    expect(world.paperclip.replies).toHaveLength(1);
  });

  it('keeps an open run alone when a write is refused for another reason', async () => {
    world.watch(PAPERCLIP_REF);
    const connection = await connected(1);
    world.paperclip.onReply = () =>
      Promise.reject(new AgentWorkError('refused', 'Úloha je uzavretá.'));
    expect(await reply()).toMatchObject(CHANGED);
    expect(connection.signal.aborted).toBe(false);
    expect(world.paperclip.connections).toHaveLength(1);
  });
});
