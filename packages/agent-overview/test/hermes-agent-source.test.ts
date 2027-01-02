import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  AgentSourceCollector,
  HermesAuthClient,
  type HermesCredentials,
  HermesSession,
  NodeHttpTransport,
} from '../src';
import { hermesCredentials, hermesSource } from './support/hermes-source';
import { HermesStub } from './support/hermes-stub';
import { MemoryCredentials } from './support/memory-credentials';
import { NOW, OLD, readSource, RECENT, statesByTitle } from './support/reading';

const seconds = (iso: string) => Date.parse(iso) / 1000;

let stub: HermesStub;

const config = () => ({ baseUrl: stub.url, signInProvider: 'sample' });

const credentials = (patch: Partial<HermesCredentials> = {}) =>
  hermesCredentials({ baseUrl: stub.url, ...patch });

const sourceWith = (store = credentials()) =>
  hermesSource({ baseUrl: stub.url, session: new HermesSession(store) });

const session = (id: string, patch = {}) => ({
  id,
  title: id,
  preview: '',
  message_count: 4,
  started_at: seconds(OLD),
  ...patch,
});

beforeEach(async () => {
  stub = await new HermesStub().start();
  stub.profiles.set('work', {
    displayName: 'Práca',
    active: [
      session('pracuje', { status: 'working' }),
      session('čaká', { status: 'waiting' }),
      session('dokončil', { status: 'idle' }),
      session('dávno ticho', { status: 'idle' }),
      session('prázdny', { status: 'idle', message_count: 0, started_at: seconds(RECENT) }),
      session('novinka', { status: 'dreaming' }),
    ],
    live: [
      session('pracuje', { last_active_at: seconds(RECENT) }),
      session('dokončil', { last_active_at: seconds(RECENT) }),
    ],
    stored: [
      session('uložený', { last_active_at: seconds(RECENT) }),
      session('starý', { last_active_at: seconds(OLD) }),
    ],
  });
});

afterEach(async () => {
  await stub.stop();
});

describe('HermesAgentSource', () => {
  it('maps sessions to overview states', async () => {
    const snapshot = await readSource(sourceWith());
    expect(snapshot).toMatchObject({ status: 'ok', detail: null });
    expect(statesByTitle(snapshot.runs)).toEqual({
      pracuje: 'working',
      čaká: 'needsMe',
      dokončil: 'done',
      novinka: 'working',
      uložený: 'done',
    });
    expect(snapshot.runs.find((run) => run.title === 'pracuje')).toMatchObject({
      project: 'Práca',
      updatedAt: RECENT,
      url: `${stub.url}/#/pracuje?profile=work`,
      work: { source: 'hermes', profile: 'work', sessionId: 'pracuje' },
    });
    expect(snapshot.runs.find((run) => run.title === 'novinka')?.detail).toBe(
      'Neznámy stav: dreaming',
    );
  });

  it('dates a finished session by its last activity, then by its end', async () => {
    const ended = '2026-01-02T08:30:00.000Z';
    stub.profiles.set('work', {
      active: [
        session('so záznamom', { status: 'idle', last_active: seconds(OLD) }),
        session('bez záznamu', { status: 'idle', last_active: seconds(ended) }),
      ],
      live: [session('so záznamom', { last_active_at: seconds(RECENT) })],
    });
    const { runs } = await readSource(sourceWith());
    expect(Object.fromEntries(runs.map((run) => [run.title, run.updatedAt]))).toEqual({
      'so záznamom': RECENT,
      'bez záznamu': ended,
    });
  });

  it('calls only read methods and sends no Origin header', async () => {
    await readSource(sourceWith());
    expect(new Set(stub.calls.map((call) => call.method))).toEqual(
      new Set(['profiles.list', 'session.active_list', 'session.list', 'session.events.since']),
    );
    expect(stub.origins).toEqual([undefined]);
    const [ticket, ...tails] = stub.paths;
    expect(ticket).toBe('POST /api/auth/ws-ticket');
    tails.forEach((path) => {
      expect(path).toMatch(/^GET \/api\/sessions\/[^/]+\/messages\?/);
    });
  });

  it('keeps the other profiles when one fails', async () => {
    stub.profiles.set('home', { displayName: 'Doma', fails: true });
    const snapshot = await readSource(sourceWith());
    expect(snapshot.status).toBe('ok');
    expect(snapshot.runs).toHaveLength(5);
    expect(snapshot.detail).toBe('Nenačítané profily: Doma.');
  });

  it('keeps the last known runs of a profile that fails to load and marks them as old', async () => {
    let now = NOW;
    const source = hermesSource({
      baseUrl: stub.url,
      session: new HermesSession(credentials()),
      now: () => now,
    });
    const home = {
      displayName: 'Doma',
      active: [session('otázka', { status: 'waiting' })],
      stored: [session('hotovo', { last_active_at: seconds(RECENT) })],
    };
    const read = async () => {
      const { status, detail, runs } = await readSource(source);
      const known = runs.filter(({ project }) => project === 'Doma');
      return {
        status,
        detail,
        states: statesByTitle(known),
        since: [...new Set(known.map(({ outdatedSince }) => outdatedSince))],
        others: runs.filter((run) => run.project === 'Práca' && !run.outdatedSince).length,
      };
    };
    const fresh = {
      status: 'ok',
      detail: null,
      states: { otázka: 'needsMe', hotovo: 'done' },
      since: [undefined],
      others: 5,
    };

    stub.profiles.set('home', home);
    expect(await read()).toEqual(fresh);

    now = new Date('2026-01-02T10:00:00.000Z');
    stub.profiles.set('home', { ...home, fails: true });
    expect(await read()).toEqual({
      ...fresh,
      detail: 'Nenačítané profily: Doma.',
      since: [NOW.toISOString()],
    });

    stub.profiles.set('home', home);
    expect(await read()).toEqual(fresh);

    stub.profiles.delete('home');
    expect((await read()).states).toEqual({});
    stub.profiles.set('home', { ...home, fails: true });
    expect((await read()).states).toEqual({});
  });

  it('is offline when no profile can be read', async () => {
    stub.profiles.set('work', { fails: true });
    expect((await readSource(sourceWith())).status).toBe('offline');
  });

  it('renews an expired sign-in and stores the rotated tokens', async () => {
    const store = credentials({ accessToken: 'expired' });
    expect((await readSource(sourceWith(store))).status).toBe('ok');
    expect(store.current).toMatchObject({ accessToken: 'access-2', refreshToken: 'refresh-2' });
  });

  it('asks for a sign-in once the refresh token is refused and stops trying', async () => {
    const source = sourceWith(credentials({ accessToken: 'expired', refreshToken: 'revoked' }));
    expect((await readSource(source)).status).toBe('signInRequired');
    const attempts = stub.paths.length;
    expect((await readSource(source)).status).toBe('signInRequired');
    expect(stub.paths).toHaveLength(attempts);
  });

  it('asks for a sign-in without stored tokens or for another address', async () => {
    const missing = await readSource(sourceWith(new MemoryCredentials<HermesCredentials>()));
    const other = await readSource(sourceWith(credentials({ baseUrl: 'https://other.test' })));
    expect([missing.status, other.status]).toEqual(['signInRequired', 'signInRequired']);
    expect(stub.paths).toEqual([]);
  });

  it('gives up on a gateway that accepts the socket but never answers', async () => {
    stub.isSilent = true;
    const snapshot = await new AgentSourceCollector({ timeoutMs: 300 }).collect(sourceWith());
    expect(snapshot).toMatchObject({ status: 'offline', runs: [] });
  });

  it('is offline when the gateway is down', async () => {
    const source = sourceWith();
    await stub.stop();
    expect((await readSource(source)).status).toBe('offline');
  });
});

describe('HermesAuthClient', () => {
  const auth = () => new HermesAuthClient(new NodeHttpTransport(), config());

  it('builds the sign-in address from the configured provider', () => {
    const url = new URL(
      auth().authorizationUrl({
        redirectUri: 'http://127.0.0.1:5000/cb',
        codeChallenge: 'challenge',
        state: 'state-1',
      }),
    );
    expect(url.pathname).toBe('/auth/native/authorize');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      provider: 'sample',
      code_challenge: 'challenge',
      code_challenge_method: 'S256',
      redirect_uri: 'http://127.0.0.1:5000/cb',
      state: 'state-1',
    });
  });

  it('exchanges the code for tokens and refuses a bad one', async () => {
    const { signal } = new AbortController();
    await expect(auth().exchange({ code: 'code-1', codeVerifier: 'v' }, signal)).resolves.toEqual({
      baseUrl: stub.url,
      provider: 'sample',
      accessToken: 'access-2',
      refreshToken: 'refresh-2',
    });
    await expect(auth().exchange({ code: 'bad', codeVerifier: 'v' }, signal)).rejects.toMatchObject(
      { status: 'signInRequired' },
    );
  });
});
