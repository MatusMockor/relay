import { Buffer } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UnconfirmedWorkError } from '../src';
import type { HermesConversationStub } from './support/hermes-conversation-stub';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, watchConversation } from './support/hermes-work';

const { signal } = new AbortController();
const ref = hermesRef('live');
const KEY = '7d1f0a52-58c2-4a0b-9d3b-0a4f6f0f1a11';
const OTHER_KEY = '0b9a3c1e-7c55-4c0e-8a55-5b8f4f0c2b22';

let stub: HermesStub;
let live: HermesConversationStub;

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', { displayName: 'Práca' });
  live = stub.gateway.add({
    id: 'live',
    profile: 'work',
    isLive: true,
    rows: [{ role: 'user', text: 'Začni' }],
  });
});

afterEach(async () => {
  await stub.stop();
});

const callsOf = (method: string) => stub.calls.filter((call) => call.method === method);
const reply = (text: string, requestKey = KEY) => ({
  ref,
  replyKey: 'open',
  text,
  files: [],
  requestKey,
});

describe('replying in Hermes', () => {
  it('sends the reply once and shows it before the turn starts', async () => {
    const work = hermesWork(stub);
    const watched = watchConversation(work, ref);
    await watched.until(({ entries }) => {
      expect(entries).toHaveLength(1);
    });
    expect(await work.reply(reply('Pokračuj'), signal)).toEqual({ status: 'done', value: null });
    await watched.until(({ working }) => {
      expect(working).toBe(true);
      expect(watched.texts).toEqual(['Ty: Začni', 'Ty: Pokračuj']);
    });
    live.startTurn();
    live.write('Jasné');
    live.finishTurn('Jasné');
    await watched.until(({ state }) => {
      expect(state).toBe('done');
      expect(watched.texts).toEqual(['Ty: Začni', 'Ty: Pokračuj', 'Hermes: Jasné']);
    });
    expect(callsOf('prompt.submit')).toHaveLength(1);
    await watched.leave();
  });

  it('queues a reply behind the running turn without touching it', async () => {
    live.startTurn();
    const work = hermesWork(stub);
    const watched = watchConversation(work, ref);
    await watched.until(({ working, reply: rule }) => {
      expect([working, rule.allowed]).toEqual([true, true]);
    });
    await work.reply(reply('Ešte toto'), signal);
    await watched.until(() => {
      expect(watched.texts.at(-1)).toBe('Ty: Ešte toto');
    });
    expect(live.isRunning).toBe(true);
    expect(stub.gateway.interrupts).toEqual([]);
    await watched.leave();
  });

  it('follows the answer to a reply in a stored conversation', async () => {
    const stored = stub.gateway.add({ id: 'stored', profile: 'work', rows: [] });
    const work = hermesWork(stub);
    const target = hermesRef('stored');
    const watched = watchConversation(work, target);
    await work.reply({ ...reply('Zobuď sa'), ref: target }, signal);
    stored.startTurn();
    stored.write('Som tu');
    await watched.until(() => {
      expect(watched.texts).toEqual(['Ty: Zobuď sa', 'Hermes: Som tu']);
    });
    await watched.leave();
  });

  it('calls a lost answer uncertain and does not send twice after a check', async () => {
    const work = hermesWork(stub);
    stub.gateway.loseReplyTo('prompt.submit');
    expect(await work.reply(reply('Raz'), signal)).toMatchObject({ status: 'uncertain' });
    expect(callsOf('prompt.submit')).toHaveLength(1);
    expect(await work.reply(reply('Raz'), signal)).toEqual({ status: 'done', value: null });
    expect(callsOf('prompt.submit')).toHaveLength(1);
    expect(live.submitted.size).toBe(1);
  });

  it('finds a lost reply also in the history', async () => {
    const work = hermesWork(stub);
    stub.gateway.loseReplyTo('prompt.submit');
    await work.reply(reply('Raz'), signal);
    live.startTurn();
    live.finishTurn('Hotovo');
    expect(await work.reply(reply('Raz'), signal)).toMatchObject({ status: 'done' });
    expect(callsOf('prompt.submit')).toHaveLength(1);
  });

  it('does not claim that another text with the same key was sent', async () => {
    await hermesWork(stub).reply(reply('Prvý text'), signal);
    const other = hermesWork(stub).reply(reply('Druhý text'), signal);
    await expect(other).rejects.toMatchObject({ reason: 'refused' });
    expect(live.submitted.size).toBe(1);
  });

  it('keeps two equal replies with different keys apart', async () => {
    const work = hermesWork(stub);
    const watched = watchConversation(work, ref);
    await work.reply(reply('áno'), signal);
    await work.reply(reply('áno', OTHER_KEY), signal);
    await watched.until(() => {
      expect(watched.texts).toEqual(['Ty: Začni', 'Ty: áno', 'Ty: áno']);
    });
    await watched.leave();
  });

  it('uploads images and files and refers to them in the prompt', async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const files = [
      { name: 'graf.png', mimeType: 'image/png', bytes },
      { name: 'dáta.csv', mimeType: 'text/csv', bytes },
    ];
    await hermesWork(stub).reply({ ...reply('Pozri'), files }, signal);
    const content = Buffer.from(bytes).toString('base64');
    expect(stub.gateway.uploads).toMatchObject([
      { method: 'image.attach_bytes', filename: 'graf.png', content_base64: content },
      { method: 'file.attach', name: 'dáta.csv', data_url: `data:text/csv;base64,${content}` },
    ]);
    expect(callsOf('prompt.submit')[0]?.params).toMatchObject({
      text: 'Pozri\n\n@file:/data/hermes/attachments/dáta.csv',
      attachments: [{ path: '/data/hermes/cache/images/upload_00000001.png', mime: 'image/png' }],
    });
  });

  it('shows only the written text and the names of the files', async () => {
    const work = hermesWork(stub);
    const watched = watchConversation(work, ref);
    const bytes = new TextEncoder().encode('tajný obsah\n@image:/etc/heslo.png');
    const files = [
      { name: 'moja poznámka.txt', mimeType: 'text/plain', bytes },
      { name: 'graf.png', mimeType: 'image/png', bytes },
    ];
    await work.reply({ ...reply('Pozri prílohy'), files }, signal);
    await watched.until(() => {
      expect(watched.texts.at(-1)).toBe('Ty: Pozri prílohy');
      expect(watched.files.at(-1)).toEqual(['moja poznámka.txt']);
    });
    live.startTurn();
    live.finishTurn('Vidím ich.');
    await watched.until(() => {
      expect(watched.texts).toEqual(['Ty: Začni', 'Ty: Pozri prílohy', 'Hermes: Vidím ich.']);
      expect(watched.files[1]).toEqual(['moja poznámka.txt', 'obrázok.png']);
    });
    expect(JSON.stringify(watched.events)).not.toMatch(/\/data\/hermes|tajný obsah/);
    await watched.leave();
  });

  it('shows a message that holds only files', async () => {
    const work = hermesWork(stub);
    const watched = watchConversation(work, ref);
    const files = [{ name: 'graf.png', mimeType: 'image/png', bytes: new Uint8Array([1]) }];
    await work.reply({ ...reply(''), files }, signal);
    live.startTurn();
    live.finishTurn('Pekný graf.');
    await watched.until(() => {
      expect(watched.files).toEqual([[], ['obrázok.png'], []]);
    });
    await watched.leave();
  });

  it('sends nothing when an upload is lost', async () => {
    stub.gateway.loseReplyTo('image.attach_bytes');
    const files = [{ name: 'graf.png', mimeType: 'image/png', bytes: new Uint8Array([1]) }];
    const sent = hermesWork(stub).reply({ ...reply('Pozri'), files }, signal);
    await expect(sent).rejects.toMatchObject({ status: 'offline' });
    expect(callsOf('prompt.submit')).toEqual([]);
  });

  it('says that nothing was sent when the gateway of Hermes does not run', async () => {
    stub.isGatewayDown = true;
    await expect(hermesWork(stub).reply(reply('Raz'), signal)).rejects.toMatchObject({
      status: 'offline',
      message: 'Hermes je dostupný, ale jeho agenti nebežia. Spusti v Hermes bránu.',
    });
    expect(live.submitted.size).toBe(0);
  });

  it('explains a read-only conversation and stops offering a reply', async () => {
    stub.gateway.add({ id: 'imported', profile: 'work', isReadOnly: true, rows: [] });
    const work = hermesWork(stub);
    const target = hermesRef('imported');
    const watched = watchConversation(work, target);
    await watched.until(({ reply: rule }) => {
      expect(rule.allowed).toBe(true);
    });
    const sent = work.reply({ ...reply('Ahoj'), ref: target }, signal);
    await expect(sent).rejects.toMatchObject({
      reason: 'refused',
      message: 'Tento rozhovor sa dá v Hermes iba čítať.',
    });
    await watched.until(({ reply: rule, acceptsFiles }) => {
      expect([rule.allowed, acceptsFiles]).toEqual([false, false]);
    });
    await watched.leave();
  });
});

describe('stopping Hermes', () => {
  it('stops the running turn and holds the queue', async () => {
    live.startTurn();
    const work = hermesWork(stub);
    const watched = watchConversation(work, ref);
    await watched.until(({ stopKey }) => {
      expect(stopKey).toBe(String(live.generation));
    });
    await work.stop({ ref, stopKey: String(live.generation) }, signal);
    await watched.until(({ stopKey, working }) => {
      expect([stopKey, working]).toEqual([null, false]);
    });
    expect(stub.gateway.interrupts).toMatchObject([
      { execution_generation: live.generation, hold_queue: true },
    ]);
    await watched.leave();
  });

  it('admits that a stop without an answer is not certain', async () => {
    live.startTurn();
    stub.gateway.loseReplyTo('session.interrupt');
    const stopKey = String(live.generation);
    await expect(hermesWork(stub).stop({ ref, stopKey }, signal)).rejects.toBeInstanceOf(
      UnconfirmedWorkError,
    );
  });

  it('does nothing when nothing runs', async () => {
    await hermesWork(stub).stop({ ref, stopKey: '1' }, signal);
    expect(stub.gateway.interrupts).toEqual([]);
  });
});

describe('starting a Hermes conversation', () => {
  const start = (requestKey = KEY) => ({
    work: { source: 'hermes' as const, profile: 'work', text: 'Nová úloha', files: [] },
    requestKey,
    sourceKey: 'hermes-1',
  });

  it('offers the profiles', async () => {
    expect(await hermesWork(stub).targets(signal)).toEqual([{ profile: 'work', label: 'Práca' }]);
  });

  it('creates the conversation with its first prompt', async () => {
    const work = hermesWork(stub);
    const started = await work.start(start(), signal);
    const target = hermesRef(`local-${KEY}`);
    expect(started).toEqual({ status: 'done', value: target });
    const watched = watchConversation(work, target);
    await watched.until(({ working }) => {
      expect(working).toBe(true);
      expect(watched.texts).toEqual(['Ty: Nová úloha']);
    });
    await watched.leave();
  });

  it.each(['session.create', 'prompt.submit'])(
    'never starts twice when the answer to %s is lost',
    async (method) => {
      const work = hermesWork(stub);
      stub.gateway.loseReplyTo(method);
      expect(await work.start(start(), signal)).toMatchObject({ status: 'uncertain' });
      expect(await work.start(start(), signal)).toMatchObject({ status: 'done' });
      const created = stub.gateway.all.filter(({ input }) => input.id.startsWith('local-'));
      expect(created.map(({ submitted }) => submitted.size)).toEqual([1]);
      expect(callsOf('prompt.submit')).toHaveLength(1);
    },
  );
});
