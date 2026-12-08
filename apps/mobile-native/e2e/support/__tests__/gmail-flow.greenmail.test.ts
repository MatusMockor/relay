import { get, request } from 'node:http';
import { createServer } from 'node:net';
import { z } from 'zod';
import type { FlowFixture } from '../flow-fixture';
import { startGmailFlow } from '../gmail-flow';
import { receivedMails } from '../received-mails';

const ControlSchema = z.object({
  behavior: z.object({ token: z.string(), refresh: z.string() }),
  grants: z.array(z.string()),
  sinkRequests: z.number(),
  tokenRequests: z.number(),
  redirectsServed: z.number(),
});

const FixtureEnvSchema = z.object({
  GMAIL_EMAIL: z.string().regex(/^gmail-e2e-[0-9a-f]{12}@gmail\.com$/),
  GMAIL_SUBJECT: z.string().regex(/^Pozdrav z Gmailu [0-9a-f]{12}$/),
  GOOGLE_STUB: z.string().regex(/^http:\/\/127\.0\.0\.1:\d+$/),
});

type Answer = { readonly status: number; readonly text: string } | { readonly failed: true };

const getText = (url: string): Promise<Answer> =>
  new Promise((resolve) => {
    const call = get(url, { agent: false }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => {
        resolve({ status: response.statusCode ?? 0, text: Buffer.concat(chunks).toString() });
      });
    });
    call.on('error', () => {
      resolve({ failed: true });
    });
  });

const jsonOf = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

const controlOf = async (stubUrl: string) => {
  const answer = await getText(`${stubUrl}/control`);
  expect(answer).toMatchObject({ status: 200 });
  const parsed = ControlSchema.safeParse('text' in answer ? jsonOf(answer.text) : null);
  expect(parsed.success).toBe(true);
  return parsed.success ? parsed.data : null;
};

const post = (url: string, body: string): Promise<number> =>
  new Promise((resolve) => {
    const call = request(url, { method: 'POST', agent: false }, (response) => {
      response.resume();
      response.on('end', () => {
        resolve(response.statusCode ?? 0);
      });
    });
    call.on('error', () => {
      resolve(0);
    });
    call.end(body);
  });

const occupiedPort = async (): Promise<{ port: number; close: () => Promise<void> }> => {
  const server = createServer();
  const listening = await new Promise<boolean>((resolve) => {
    server.once('error', () => {
      resolve(false);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve(true);
    });
  });
  expect(listening).toBe(true);
  const address = server.address();
  return {
    port: typeof address === 'object' && address !== null ? address.port : 0,
    close: () =>
      new Promise<void>((resolve) => {
        if (!server.listening) {
          resolve();
          return;
        }
        server.close(() => {
          resolve();
        });
      }),
  };
};

describe('Gmail e2e flow fixture', () => {
  const fixtures: FlowFixture[] = [];

  afterEach(async () => {
    for (const fixture of fixtures.splice(0)) {
      await fixture.close();
    }
  });

  const started = async (): Promise<FlowFixture | null> => {
    const start = await startGmailFlow(0);
    expect(start).toMatchObject({ ok: true });
    if (!start.ok) {
      return null;
    }
    fixtures.push(start.fixture);
    return start.fixture;
  };

  const envOf = (fixture: FlowFixture | null) => {
    const env = FixtureEnvSchema.safeParse(fixture?.env);
    expect(env.success).toBe(true);
    return env.success ? env.data : { GMAIL_EMAIL: '', GMAIL_SUBJECT: '', GOOGLE_STUB: '' };
  };

  it('seeds a Gmail mailbox and serves the Google stub control', async () => {
    const env = envOf(await started());

    expect(await controlOf(env.GOOGLE_STUB)).toEqual({
      behavior: { token: 'answer', refresh: 'approve' },
      grants: [],
      sinkRequests: 0,
      tokenRequests: 0,
      redirectsServed: 0,
    });
    expect(await receivedMails(env.GMAIL_EMAIL)).toEqual({
      ok: true,
      count: 1,
      lastSubject: env.GMAIL_SUBJECT,
    });
  });

  it('counts the token requests and the redirects it served', async () => {
    const env = envOf(await started());

    expect(await post(`${env.GOOGLE_STUB}/control`, JSON.stringify({ token: 'redirect' }))).toBe(
      200,
    );
    expect(await post(`${env.GOOGLE_STUB}/token`, 'grant_type=authorization_code&code=x')).toBe(
      307,
    );

    expect(await controlOf(env.GOOGLE_STUB)).toMatchObject({
      grants: [],
      sinkRequests: 0,
      tokenRequests: 1,
      redirectsServed: 1,
    });
  });

  it('switches the refresh answer through the control', async () => {
    const env = envOf(await started());

    expect(await post(`${env.GOOGLE_STUB}/control`, JSON.stringify({ refresh: 'reject' }))).toBe(
      200,
    );
    expect(await post(`${env.GOOGLE_STUB}/control`, JSON.stringify({ refresh: 'later' }))).toBe(
      400,
    );
    expect(await post(`${env.GOOGLE_STUB}/token`, 'grant_type=refresh_token&refresh_token=x')).toBe(
      400,
    );

    expect(await controlOf(env.GOOGLE_STUB)).toMatchObject({
      behavior: { token: 'answer', refresh: 'reject' },
      grants: ['refresh_token'],
    });
  });

  it('closes the stub and deletes the mailbox', async () => {
    const fixture = await started();
    const env = envOf(fixture);
    fixtures.splice(0);

    await fixture?.close();

    expect(await getText(`${env.GOOGLE_STUB}/control`)).toEqual({ failed: true });
    expect(await receivedMails(env.GMAIL_EMAIL)).toMatchObject({ ok: false });
  });

  it('answers a failure when the stub port is taken', async () => {
    const taken = await occupiedPort();

    const start = await startGmailFlow(taken.port);
    await taken.close();

    expect(start.ok).toBe(false);
    expect(start.ok ? '' : start.reason).toContain('EADDRINUSE');
  });
});
