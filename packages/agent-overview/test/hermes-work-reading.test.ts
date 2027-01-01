import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HermesStub } from './support/hermes-stub';
import { hermesRef, hermesWork, watchConversation } from './support/hermes-work';

let stub: HermesStub;

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', { displayName: 'Práca' });
});

afterEach(async () => {
  await stub.stop();
});

const { signal } = new AbortController();
const methods = () => new Set(stub.calls.map(({ method }) => method));

describe('opening a Hermes conversation', () => {
  it('reads a stored conversation without touching it', async () => {
    stub.gateway.add({
      id: 'stored-1',
      profile: 'work',
      title: 'Plán týždňa',
      rows: [
        { role: 'user', text: 'Priprav plán.' },
        { role: 'tool', tool_call_id: 'call-1', name: 'read_file', context: 'plan.md' },
        { role: 'tool', tool_call_id: 'call-2', name: 'read_file', context: 'ciele.md' },
        { role: 'assistant', text: 'Plán je **hotový**.' },
      ],
    });
    const watched = watchConversation(hermesWork(stub), hermesRef('stored-1'));
    await watched.until(({ entries }) => {
      expect(entries).toHaveLength(3);
    });
    expect(watched.detail).toMatchObject({
      title: 'Plán týždňa',
      place: 'Práca',
      state: 'done',
      working: false,
      stopKey: null,
      reply: { allowed: true },
      acceptsFiles: true,
      hasEarlier: false,
      requests: [],
    });
    expect(watched.feed).toEqual([
      'Ty: Priprav plán.',
      '[Prečítal 2 súbory]',
      'Hermes: Plán je **hotový**.',
    ]);
    expect(watched.detail?.entries[1]).toMatchObject({
      detail: 'read_file: plan.md\nread_file: ciele.md',
      state: 'done',
    });
    await watched.leave();
    expect(stub.gateway.opens).toEqual([]);
    expect(methods()).toEqual(
      new Set(['session.active_list', 'session.list', 'session.transcript', 'profiles.list']),
    );
  });

  it('follows a live conversation without joining it', async () => {
    const live = stub.gateway.add({
      id: 'live-1',
      profile: 'work',
      isLive: true,
      rows: [{ role: 'user', text: 'Ahoj' }],
    });
    live.startTurn();
    const watched = watchConversation(hermesWork(stub), hermesRef('live-1'));
    await watched.until(({ stopKey }) => {
      expect(stopKey).toBe(String(live.generation));
    });
    await watched.leave();
    expect([stub.gateway.opens, stub.gateway.detached]).toEqual([[], []]);
    expect(live.isRunning).toBe(true);
    expect(stub.calls.filter(({ params }) => 'end_reason' in params)).toEqual([]);
    expect(methods()).not.toContain('session.interrupt');
  });

  it('keeps hidden and internal rows out and machine notices quiet', async () => {
    stub.gateway.add({
      id: 'noisy',
      profile: 'work',
      rows: [
        { role: 'user', text: 'Skrytý pokyn', display_kind: 'hidden' },
        { role: 'user', text: 'Interná správa', display_kind: 'internal_notification' },
        { role: 'system', text: 'Systémový text' },
        { role: 'user', text: 'kópia', display_metadata: { model_only: true } },
        { role: 'user', text: 'Otázka\n--- Attached Context ---\nobsah súboru' },
        { role: 'assistant', text: '  ' },
        { role: 'user', text: '[dlhý text]', display_kind: 'process_complete' },
        { role: 'system', text: 'zhrnutie', row_kind: 'compaction' },
        {
          role: 'assistant',
          text: 'Skús to znova.',
          display_kind: 'failed_turn',
          display_metadata: { error: 'Model neodpovedal' },
        },
      ],
    });
    const watched = watchConversation(hermesWork(stub), hermesRef('noisy'));
    await watched.until(({ state }) => {
      expect(state).toBe('failed');
    });
    expect(watched.feed).toEqual([
      'Ty: Otázka',
      '[Skončil proces na pozadí]',
      '[Hermes zhrnul staršiu časť rozhovoru]',
      '[Hermes prácu nedokončil]',
    ]);
    expect(watched.detail?.entries.at(-1)).toMatchObject({
      detail: 'Model neodpovedal',
      state: 'failed',
    });
    await watched.leave();
  });

  it.each([
    ['Pozri @file:/data/a/plán.md, prosím', 'Pozri plán.md, prosím', ['plán.md']],
    ['Pozri @file:src/main.ts prosím', 'Pozri @file:src/main.ts prosím', []],
    ['@image:`/data/a b/graf.png`\n\nČo to je?', 'Čo to je?', ['graf.png']],
    ['Čo to je?\n[image]', 'Čo to je?', ['obrázok']],
    ['Čo to je?\n@image:/data/graf.png\n[image]', 'Čo to je?', ['graf.png']],
    ['[Audio attached at: /data/hlas.ogg]', '', ['hlas.ogg']],
    ['```\n@image:/x.png\n```', '```\n@image:/x.png\n```', []],
  ])('separates the files from the own message %j', async (text, markdown, names) => {
    stub.gateway.add({ id: 'files', profile: 'work', rows: [{ role: 'user', text }] });
    const watched = watchConversation(hermesWork(stub), hermesRef('files'));
    await watched.until(({ entries }) => {
      expect(entries).toMatchObject([{ markdown, files: names.map((name) => ({ name })) }]);
    });
    await watched.leave();
  });

  it('reads a long run of closing marks without slowing down', async () => {
    const text = `Pozri @file:/data/a${'.'.repeat(300_000)}x`;
    stub.gateway.add({ id: 'marks', profile: 'work', rows: [{ role: 'user', text }] });
    const startedAt = performance.now();
    const watched = watchConversation(hermesWork(stub), hermesRef('marks'));
    await watched.until(({ entries }) => {
      expect(entries).toHaveLength(1);
    });
    expect(performance.now() - startedAt).toBeLessThan(3_000);
    await watched.leave();
  });

  it('recognises a stored tool that reports its failure', async () => {
    const tool = (id: string, content: unknown) => ({
      role: 'tool',
      tool_call_id: id,
      name: 'patch',
      context: `${id}.md`,
      content: JSON.stringify(content),
    });
    const rows = [
      tool('a', { success: true, error: null }),
      tool('b', { success: false, error: 'Nenašiel sa text' }),
      tool('c', { error: 'Zakázaná cesta' }),
    ];
    stub.gateway.add({ id: 'tools', profile: 'work', rows });
    const watched = watchConversation(hermesWork(stub), hermesRef('tools'));
    await watched.until(() => {
      expect(watched.steps).toEqual([
        'done patch: a.md',
        'failed patch: b.md (nepodarilo sa)\npatch: c.md (nepodarilo sa)',
      ]);
    });
    await watched.leave();
  });

  it('shows a message that came from elsewhere', async () => {
    const stored = stub.gateway.add({
      id: 'chat',
      profile: 'work',
      source: 'telegram',
      rows: [{ role: 'user', text: 'Prvá' }],
    });
    const watched = watchConversation(hermesWork(stub), hermesRef('chat'));
    await watched.until(({ entries }) => {
      expect(entries).toHaveLength(1);
    });
    stored.add({ role: 'user', text: 'Druhá z telefónu' });
    await watched.until(() => {
      expect(watched.texts).toEqual(['Ty: Prvá', 'Ty: Druhá z telefónu']);
    });
    await watched.leave();
  });

  it('follows a stored conversation once somebody starts it', async () => {
    const stored = stub.gateway.add({
      id: 'quiet',
      profile: 'work',
      rows: [{ role: 'user', text: 'Prvá' }],
    });
    const watched = watchConversation(hermesWork(stub), hermesRef('quiet'));
    await watched.until(({ entries }) => {
      expect(entries).toHaveLength(1);
    });
    stored.isLive = true;
    stored.startTurn();
    stored.write('Už to ');
    await watched.until(({ working }) => {
      expect(working).toBe(true);
    });
    stored.write('robím');
    await watched.until(() => {
      expect(watched.texts.at(-1)).toBe('Hermes: Už to robím');
    });
    expect(stub.gateway.opens).toEqual([]);
    await watched.leave();
  });

  it('reads older pages on demand, also with an unknown place', async () => {
    const rows = Array.from({ length: 230 }, (_, index) => ({
      role: index % 2 === 0 ? 'user' : 'assistant',
      text: `Správa ${String(index + 1)}`,
    }));
    stub.gateway.add({ id: 'long', profile: 'work', rows });
    const work = hermesWork(stub);
    const watched = watchConversation(work, hermesRef('long'));
    await watched.until(({ hasEarlier }) => {
      expect(hasEarlier).toBe(true);
    });
    const oldest = watched.detail?.entries[0]?.id ?? '';
    const page = await work.earlier(hermesRef('long'), oldest, signal);
    expect(page.hasEarlier).toBe(true);
    expect(page.entries).toHaveLength(100);
    expect(page.entries.at(-1)).toMatchObject({ markdown: 'Správa 130' });
    const first = await work.earlier(hermesRef('long'), page.entries[0]?.id ?? '', signal);
    expect(first).toMatchObject({ hasEarlier: false });
    expect(first.entries).toHaveLength(30);
    const fresh = await hermesWork(stub).earlier(hermesRef('long'), oldest, signal);
    expect(fresh.entries).toEqual(page.entries);
    await watched.leave();
  });

  it('keeps every call in the profile of the conversation', async () => {
    stub.profiles.set('home', { displayName: 'Doma' });
    stub.gateway.add({ id: 'mine', profile: 'home', isLive: true, rows: [] });
    const watched = watchConversation(hermesWork(stub), hermesRef('mine', 'home'));
    await watched.until(({ place }) => {
      expect(place).toBe('Doma');
    });
    await watched.leave();
    const scoped = stub.calls.filter(({ method }) => method !== 'profiles.list');
    expect(new Set(scoped.map(({ params }) => params.profile))).toEqual(new Set(['home']));
  });

  it('says that the conversation does not exist and ends', async () => {
    const watched = watchConversation(hermesWork(stub), hermesRef('gone'));
    await watched.finished;
    expect(watched.events).toEqual([
      {
        type: 'problem',
        problem: { code: 'notFound', message: 'Rozhovor sa v Hermes nenašiel.' },
      },
    ]);
  });
});
