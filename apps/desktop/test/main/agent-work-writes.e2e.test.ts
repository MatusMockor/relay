import { AgentSourceError, AgentWorkError, UnconfirmedWorkError } from '@relay/agent-overview';
import type { AgentWorkWrite } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expectOk } from './support/agent-overview-world';
import { AgentWorkWorld } from './support/agent-work-world';
import { HERMES_REF, PAPERCLIP_REF } from './support/stub-agent-work';

const KEY = '33333333-3333-4333-8333-333333333333';
const OTHER_KEY = '44444444-4444-4444-8444-444444444444';
const DONE: AgentWorkWrite<null> = { status: 'done', value: null };
const LOST: AgentWorkWrite<null> = { status: 'uncertain', message: 'Odpoveď neprišla.' };

const heldWrite = () => {
  let release = (_result: AgentWorkWrite<null>): void => undefined;
  const result = new Promise<AgentWorkWrite<null>>((resolve) => {
    release = resolve;
  });
  return {
    answer: () => result,
    release: () => {
      release(DONE);
    },
  };
};

describe('writes to agents over IPC', () => {
  let world: AgentWorkWorld;

  beforeEach(async () => {
    world = await AgentWorkWorld.start();
  });

  afterEach(async () => {
    await world.close();
  });

  const reply = (text = 'Pokračuj.', requestKey = KEY) =>
    world.bridge.invoke('local.agentWork.reply', {
      ref: PAPERCLIP_REF,
      sourceKey: world.sourceKey('paperclip'),
      replyKey: world.key('paperclip', 'open'),
      text,
      files: [],
      requestKey,
    });

  it('sends nothing while runs are only opened and read', async () => {
    const watched = world.watch(PAPERCLIP_REF);
    await expect.poll(() => world.paperclip.live.length).toBe(1);
    expectOk(
      await world.bridge.invoke('local.agentWork.earlier', { ref: PAPERCLIP_REF, before: 'e-1' }),
    );
    expectOk(await world.bridge.invoke('local.agentWork.targets'));
    watched.leave();
    await expect.poll(() => world.paperclip.live.length).toBe(0);

    const { replies, decisions, starts, stops, resumed } = world.paperclip;
    expect([replies, decisions, starts, stops, resumed]).toEqual([[], [], [], [], []]);
  });

  it('makes one request of a double click and remembers its outcome', async () => {
    const held = heldWrite();
    world.paperclip.onReply = held.answer;
    const clicks = Promise.all([reply(), reply()]);
    await expect.poll(() => world.paperclip.replies.length).toBe(1);
    held.release();

    expect((await clicks).map(expectOk)).toEqual([DONE, DONE]);
    expect(expectOk(await reply())).toEqual(DONE);
    expect(world.paperclip.replies).toHaveLength(1);
    expect(expectOk(await reply('Pokračuj.', OTHER_KEY))).toEqual(DONE);
    expect(world.paperclip.replies).toHaveLength(2);
  });

  it('never repeats an uncertain write by itself and repeats it with the same key when asked', async () => {
    world.paperclip.onReply = () => Promise.resolve(LOST);
    expect(expectOk(await reply())).toEqual(LOST);
    expect(world.paperclip.replies).toHaveLength(1);

    world.paperclip.onReply = () => Promise.resolve(DONE);
    expect(expectOk(await reply())).toEqual(DONE);
    expect(world.paperclip.replies.map(({ requestKey }) => requestKey)).toEqual([KEY, KEY]);
  });

  it('refuses a changed text under the key of a write that may have arrived', async () => {
    world.paperclip.onReply = () => Promise.resolve(LOST);
    expectOk(await reply());

    expect(await reply('Iný text.')).toMatchObject({ ok: false, error: { code: 'conflict' } });
    expect(world.paperclip.replies).toHaveLength(1);
  });

  it('keeps guarding the key when a repeated write fails for sure', async () => {
    world.paperclip.onReply = () => Promise.resolve(LOST);
    expectOk(await reply());
    world.paperclip.onReply = () => Promise.reject(new AgentSourceError('offline', 'Nedostupné.'));
    expect(await reply()).toMatchObject({ ok: false });

    expect(await reply('Iný text.')).toMatchObject({ ok: false, error: { code: 'conflict' } });
  });

  it('lets the owner change the text after a write that surely failed', async () => {
    world.paperclip.onReply = () =>
      Promise.reject(new AgentWorkError('refused', 'Úloha je uzavretá.'));
    expect(await reply()).toEqual({
      ok: false,
      error: { code: 'conflict', message: 'Úloha je uzavretá.' },
    });

    world.paperclip.onReply = () => Promise.resolve(DONE);
    expect(expectOk(await reply('Iný text.'))).toEqual(DONE);
  });

  it('reports an unexpected failure as uncertain', async () => {
    world.paperclip.onReply = () => Promise.reject(new TypeError('broken answer'));

    expect(expectOk(await reply())).toMatchObject({ status: 'uncertain' });
    expect(world.harness.logs.messages()).toContain('Agent work write ended unexpectedly');
  });

  it.each(['hiding', 'disconnecting'])('reports a write cut by %s as uncertain', async (way) => {
    world.paperclip.onReply = heldWrite().answer;
    const sent = reply();
    await expect.poll(() => world.paperclip.replies.length).toBe(1);
    await (way === 'hiding' ? world.hide(['paperclip']) : world.disconnect('paperclip'));

    expect(expectOk(await sent)).toMatchObject({ status: 'uncertain' });
    expect(world.paperclip.replies).toHaveLength(1);
  });

  it('asks for a sign-in without losing the right to send the same text again', async () => {
    world.hermes.onReply = () =>
      Promise.reject(new AgentSourceError('signInRequired', 'Prihlás sa do Hermes.'));
    const send = () =>
      world.bridge.invoke('local.agentWork.reply', {
        ref: HERMES_REF,
        sourceKey: world.sourceKey('hermes'),
        replyKey: world.key('hermes', 'open'),
        text: 'Ahoj',
        files: [],
        requestKey: KEY,
      });
    expect(await send()).toMatchObject({
      error: { code: 'unauthorized', message: 'Prihlás sa do Hermes.' },
    });

    world.hermes.onReply = () => Promise.resolve(DONE);
    expect(expectOk(await send())).toEqual(DONE);
  });

  it('decides, starts new work and tells apart the files of two starts', async () => {
    const decided = await world.bridge.invoke('local.agentWork.decide', {
      ref: PAPERCLIP_REF,
      requestId: world.key('paperclip', 'review-1'),
      decision: { kind: 'return', note: 'Doplň ceny.' },
      requestKey: KEY,
    });
    expect(expectOk(decided)).toEqual(DONE);
    expect(world.paperclip.decisions).toMatchObject([{ requestId: 'review-1' }]);

    const targets = expectOk(await world.bridge.invoke('local.agentWork.targets'));
    const sourceKey = targets.sourceKeys?.hermes ?? '';
    const start = (byte: number) =>
      world.bridge.invoke('local.agentWork.start', {
        work: {
          source: 'hermes',
          profile: 'default',
          text: 'Zhrň podklady.',
          files: [{ name: 'a.txt', mimeType: 'text/plain', bytes: new Uint8Array([byte]) }],
        },
        requestKey: OTHER_KEY,
        sourceKey,
      });
    expect(expectOk(await start(1))).toEqual({ status: 'done', value: HERMES_REF });
    expect(await start(2)).toMatchObject({ ok: false, error: { code: 'conflict' } });
    expect(world.hermes.starts).toHaveLength(1);
  });

  it('refuses too many or too large files before anything is sent', async () => {
    const send = (files: { name: string; mimeType: string; bytes: Uint8Array<ArrayBuffer> }[]) =>
      world.bridge.invoke('local.agentWork.reply', {
        ref: PAPERCLIP_REF,
        sourceKey: world.sourceKey('paperclip'),
        replyKey: world.key('paperclip', 'open'),
        text: 'Ahoj',
        files,
        requestKey: KEY,
      });
    const file = (size: number) => ({
      name: 'a.txt',
      mimeType: 'text/plain',
      bytes: new Uint8Array(size),
    });

    expect(await send(Array.from({ length: 6 }, () => file(1)))).toMatchObject({
      error: {
        code: 'validation_failed',
        issues: [{ message: 'Naraz sa dá priložiť najviac 5 súborov.' }],
      },
    });
    expect(await send([file(10 * 1024 * 1024 + 1)])).toMatchObject({
      error: { code: 'validation_failed', issues: [{ message: 'Súbor je väčší ako 10 MB.' }] },
    });
    expect(world.paperclip.replies).toEqual([]);
  });

  it('stops once for a double click and says when the result is not known', async () => {
    let release = (): void => undefined;
    world.hermes.onStop = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const stop = () =>
      world.bridge.invoke('local.agentWork.stop', {
        ref: HERMES_REF,
        stopKey: world.key('hermes', 'run-1'),
      });
    const clicks = Promise.all([stop(), stop()]);
    await expect.poll(() => world.hermes.stops.length).toBe(1);
    release();
    expect((await clicks).map(expectOk)).toEqual([{ ok: true }, { ok: true }]);
    expect(world.hermes.stops).toHaveLength(1);

    world.hermes.onStop = () => Promise.reject(new TypeError('broken answer'));
    expect(await stop()).toMatchObject({ ok: false, error: { delivery: 'uncertain' } });

    world.hermes.onStop = () => Promise.reject(new UnconfirmedWorkError('Bez potvrdenia.'));
    expect(await stop()).toMatchObject({ ok: false, error: { delivery: 'uncertain' } });
  });

  it('reads the list of the written source again and leaves the other one alone', async () => {
    const changed: string[] = [];
    world.bridge.subscribe('local.agents.events', {
      onEvent: (event) => {
        if (event.type === 'source.changed') {
          changed.push(event.snapshot.source);
        }
      },
    });
    await expect.poll(() => new Set(changed).size).toBe(3);
    changed.length = 0;
    expectOk(await reply());

    await expect.poll(() => changed).toEqual(['paperclip']);
  });
});
