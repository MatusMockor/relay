import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { HermesConversationStub } from './support/hermes-conversation-stub';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, watchConversation } from './support/hermes-work';

const { signal } = new AbortController();
const ref = hermesRef('live');
const KEY = '7d1f0a52-58c2-4a0b-9d3b-0a4f6f0f1a11';
const OTHER_KEY = '0b9a3c1e-7c55-4c0e-8a55-5b8f4f0c2b22';
const IMAGE = { name: 'graf.png', mimeType: 'image/png', bytes: new Uint8Array([1]) };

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

const reply = (text: string, requestKey = KEY, replyKey = 'open') => ({
  ref,
  replyKey,
  text,
  files: [],
  requestKey,
});

const open = async (work = hermesWork(stub)) => {
  const watched = watchConversation(work, ref);
  await watched.until(({ entries }) => {
    expect(entries.length).toBeGreaterThan(0);
  });
  return watched;
};

const hold = (...texts: readonly string[]) => {
  texts.forEach((text, index) => {
    live.queue(`held-${String(index + 1)}`, text);
  });
  live.hold();
};

describe('the key of a sent message', () => {
  it('stays with the message from the queue to the history', async () => {
    const work = hermesWork(stub);
    const watched = await open(work);
    await work.reply(reply('Pokračuj'), signal);
    const sent = { kind: 'message', markdown: 'Pokračuj', requestKey: KEY };
    await watched.until(({ entries }) => {
      expect(entries.at(-1)).toMatchObject(sent);
    });
    live.startTurn();
    live.finishTurn('Jasné');
    await watched.until(({ entries }) => {
      expect(entries).toMatchObject([{ requestKey: null }, sent, { requestKey: null }]);
    });
    await watched.leave();
  });

  it('is never claimed for an equal message from elsewhere', async () => {
    live.queue('from-phone', 'Pokračuj');
    live.inform();
    const watched = await open();
    await watched.until(({ entries }) => {
      expect(entries.at(-1)).toMatchObject({ markdown: 'Pokračuj', requestKey: null });
    });
    await watched.leave();
  });

  it('shows messages that Hermes joined only once and never sends them again', async () => {
    const work = hermesWork(stub);
    live.startTurn();
    const watched = await open(work);
    await work.reply(reply('Prvá'), signal);
    stub.gateway.loseReplyTo('prompt.submit');
    const second = reply('Druhá', OTHER_KEY);
    expect(await work.reply(second, signal)).toMatchObject({ status: 'uncertain' });
    live.finishTurn('Hotovo.');
    live.startTurn(2);
    live.write('Robím oboje');
    await watched.until(() => {
      expect(watched.texts).toEqual([
        'Ty: Začni',
        'Hermes: Hotovo.',
        'Ty: Prvá\n\nDruhá',
        'Hermes: Robím oboje',
      ]);
    });
    live.finishTurn('Robím oboje');
    await watched.until(({ working }) => {
      expect(working).toBe(false);
      expect(watched.texts).toHaveLength(4);
    });
    expect(await work.reply(second, signal)).toEqual({ status: 'done', value: null });
    expect(live.submitted.size).toBe(2);
    await watched.leave();
  });
});

describe('a held queue of Hermes', () => {
  it('shows what waits and says that a reply releases it', async () => {
    const work = hermesWork(stub);
    hold('Prvá', 'Druhá');
    const watched = await open(work);
    await watched.until(({ replyKey, replyNotice, working }) => {
      expect([replyKey, working]).toEqual([expect.stringMatching(/^held:/), false]);
      expect(replyNotice).toBe(
        'Odoslaním uvoľníš aj 2 pozastavené správy. Hermes ich spracuje ako prvé.',
      );
    });
    expect(watched.feed).toEqual([
      'Ty: Začni',
      '[Rad je pozastavený, tieto správy v ňom čakajú]',
      'Ty: Prvá',
      'Ty: Druhá',
    ]);
    await work.reply(reply('Pokračuj', KEY, watched.detail?.replyKey), signal);
    await watched.until(({ replyKey, replyNotice }) => {
      expect([replyKey, replyNotice]).toEqual(['open', null]);
      expect(watched.feed.slice(1)).toEqual(['Ty: Prvá', 'Ty: Druhá', 'Ty: Pokračuj']);
    });
    await watched.leave();
  });

  it('sends nothing when the queue was held after the owner looked', async () => {
    const work = hermesWork(stub);
    const watched = await open(work);
    hold('Prvá');
    await expect(work.reply(reply('Pokračuj'), signal)).rejects.toMatchObject({
      reason: 'changed',
    });
    expect([live.submitted.size, live.isHeld]).toEqual([0, true]);
    await watched.until(({ replyNotice }) => {
      expect(replyNotice).toBe(
        'Odoslaním uvoľníš aj 1 pozastavenú správu. Hermes ju spracuje ako prvú.',
      );
    });
    await watched.leave();
  });

  it('sends nothing when other messages are held than the owner saw', async () => {
    const work = hermesWork(stub);
    hold('Prvá');
    const watched = await open(work);
    await watched.until(({ replyNotice }) => {
      expect(replyNotice).not.toBeNull();
    });
    const seen = watched.detail?.replyKey;
    await watched.leave();
    live.queue('held-2', 'Druhá');
    await expect(work.reply(reply('Pokračuj', KEY, seen), signal)).rejects.toMatchObject({
      reason: 'changed',
    });
    expect([live.submitted.size, live.isHeld]).toEqual([0, true]);
  });

  it('sends nothing when the queue was held while the files were sent', async () => {
    stub.gateway.onUpload = () => {
      hold('Prvá');
    };
    const sent = hermesWork(stub).reply({ ...reply('Pozri'), files: [IMAGE] }, signal);
    await expect(sent).rejects.toMatchObject({ reason: 'changed' });
    expect([live.submitted.size, live.isHeld]).toEqual([0, true]);
  });

  it.each([
    ['the conversation is no longer live', false],
    ['the server starts anew', true],
  ])('forgets what was held when %s', async (_name, isLive) => {
    hold('Prvá');
    const watched = await open();
    await watched.until(({ replyNotice }) => {
      expect(replyNotice).not.toBeNull();
    });
    live.pending.length = 0;
    live.isHeld = false;
    live.restart();
    live.isLive = isLive;
    await watched.until(({ replyKey, replyNotice, working }) => {
      expect([replyKey, replyNotice, working]).toEqual(['open', null, false]);
      expect(watched.feed).toEqual(['Ty: Začni']);
    });
    live.isLive = true;
    live.queue('new-1', 'Nová');
    live.emit('session.info', { pending: live.pending, running: false });
    await watched.until(({ replyKey, replyNotice }) => {
      expect(watched.feed).toEqual(['Ty: Začni', 'Ty: Nová']);
      expect([replyKey, replyNotice]).toEqual(['open', null]);
    });
    live.hold();
    await watched.until(({ replyNotice }) => {
      expect(replyNotice).toContain('aj 1 pozastavenú správu');
      expect(watched.feed.slice(2)).toEqual(['Ty: Nová']);
    });
    await watched.leave();
  });

  it('keeps what is held when only the followed events are gone', async () => {
    hold('Prvá');
    const watched = await open();
    await watched.until(({ replyNotice }) => {
      expect(replyNotice).not.toBeNull();
    });
    const held = watched.detail?.replyKey;
    const reads = () => stub.calls.filter(({ method }) => method === 'session.events.since').length;
    const before = reads();
    live.emit('thinking.delta', { text: '…' });
    live.evict();
    await expect.poll(reads).toBeGreaterThan(before + 5);
    live.emit('session.title', { title: 'Nový názov' });
    await watched.until(({ title }) => {
      expect(title).toBe('Nový názov');
    });
    expect(watched.detail?.replyKey).toBe(held);
    expect(watched.detail?.replyNotice).toContain('aj 1 pozastavenú správu');
    expect(watched.feed.at(-1)).toBe('Ty: Prvá');
    await watched.leave();
  });

  it('recognises its own delivered reply also after the queue was held', async () => {
    const work = hermesWork(stub);
    stub.gateway.loseReplyTo('prompt.submit');
    expect(await work.reply(reply('Raz'), signal)).toMatchObject({ status: 'uncertain' });
    live.hold();
    expect(await work.reply(reply('Raz'), signal)).toEqual({ status: 'done', value: null });
    expect([live.submitted.size, live.isHeld]).toEqual([1, true]);
  });
});
