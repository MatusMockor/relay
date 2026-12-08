import { get, request } from 'node:http';
import { z } from 'zod';
import type { FlowFixture } from '../flow-fixture';
import { startGmailFlow } from '../gmail-flow';
import { receivedMails } from '../received-mails';

const ControlSchema = z.object({
  behavior: z.object({ token: z.string() }),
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

type Answer = { readonly status: number; readonly body: unknown } | { readonly failed: true };

const getJson = (url: string): Promise<Answer> =>
  new Promise((resolve) => {
    const call = get(url, { agent: false }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => {
        resolve({
          status: response.statusCode ?? 0,
          body: JSON.parse(Buffer.concat(chunks).toString()),
        });
      });
    });
    call.on('error', () => {
      resolve({ failed: true });
    });
  });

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

describe('Gmail e2e flow fixture', () => {
  const fixtures: FlowFixture[] = [];

  afterEach(async () => {
    for (const fixture of fixtures.splice(0)) {
      await fixture.close();
    }
  });

  it('seeds a Gmail mailbox and serves the Google stub control', async () => {
    const fixture = await startGmailFlow(0);
    fixtures.push(fixture);
    const env = FixtureEnvSchema.parse(fixture.env);

    const control = await getJson(`${env.GOOGLE_STUB}/control`);

    expect(control).toMatchObject({ status: 200 });
    expect('body' in control ? ControlSchema.parse(control.body) : null).toEqual({
      behavior: { token: 'answer' },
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
    const fixture = await startGmailFlow(0);
    fixtures.push(fixture);
    const env = FixtureEnvSchema.parse(fixture.env);

    expect(await post(`${env.GOOGLE_STUB}/control`, JSON.stringify({ token: 'redirect' }))).toBe(
      200,
    );
    expect(await post(`${env.GOOGLE_STUB}/token`, 'grant_type=authorization_code&code=x')).toBe(
      307,
    );
    const control = await getJson(`${env.GOOGLE_STUB}/control`);

    expect('body' in control ? ControlSchema.parse(control.body) : null).toMatchObject({
      grants: [],
      sinkRequests: 0,
      tokenRequests: 1,
      redirectsServed: 1,
    });
  });

  it('closes the stub and deletes the mailbox', async () => {
    const fixture = await startGmailFlow(0);
    const env = FixtureEnvSchema.parse(fixture.env);

    await fixture.close();

    expect(await getJson(`${env.GOOGLE_STUB}/control`)).toEqual({ failed: true });
    expect(await receivedMails(env.GMAIL_EMAIL)).toMatchObject({ ok: false });
  });
});
