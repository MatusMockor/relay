import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NodeHttpTransport } from '../src';
import { AllowlistTransport } from '../src/http/allowlist-transport';
import { PaperclipClient } from '../src/paperclip/paperclip-client';
import { PAPERCLIP_WORK_ROUTES } from '../src/paperclip/work/paperclip-work-routes';
import { COMPANY_ID, issueId, PaperclipStub } from './support/paperclip-stub';

const { signal } = new AbortController();
const ISSUE = `/api/issues/${issueId(1)}`;

describe('routes of work with Paperclip', () => {
  let stub: PaperclipStub;

  beforeEach(async () => {
    stub = await new PaperclipStub().start();
  });

  afterEach(async () => {
    await stub.stop();
  });

  it.each([
    ['PATCH', `/api/companies/${COMPANY_ID}`],
    ['PATCH', `/api/agents/${issueId(1)}`],
    ['PATCH', '/api/issues/ACM-1'],
    ['GET', '/api/issues/ACM-1'],
    ['POST', `/api/agents/${issueId(1)}/pause`],
    ['POST', `/api/agents/${issueId(1)}/heartbeat/invoke`],
    ['POST', `/api/agents/${issueId(1)}/wakeup?force=true`],
    ['GET', `/api/agents/${issueId(1)}/wakeup`],
    ['POST', `/api/companies/${COMPANY_ID}/search`],
    ['GET', `/api/companies/${COMPANY_ID}/search/extract?q=a`],
    ['GET', `/api/companies/${COMPANY_ID}/search?q=a&scope=comments`],
    ['POST', `/api/approvals/${issueId(1)}/resubmit`],
    ['POST', `${ISSUE}/documents/report`],
    ['POST', `${ISSUE}/comments?reopen=true`],
    ['GET', `/api/companies/${COMPANY_ID}/secrets`],
    ['GET', `${ISSUE}/comments?include=all`],
    ['GET', `${ISSUE}/../../agents/me`],
  ] as const)('refuses %s %s', async (method, path) => {
    const transport = new AllowlistTransport(
      new NodeHttpTransport(),
      stub.url,
      PAPERCLIP_WORK_ROUTES,
    );
    const call = transport.send({ method, url: new URL(path, stub.url), signal });
    await expect(call).rejects.toMatchObject({ name: 'ForbiddenCallError' });
    expect(stub.requests).toEqual([]);
  });

  it('keeps the overview client away from everything work may do', async () => {
    const sent: string[] = [];
    const client = new PaperclipClient(
      {
        send: ({ method, url }) => {
          sent.push(`${method} ${url.pathname}`);
          return new NodeHttpTransport().send({ method, url, signal });
        },
      },
      stub.url,
      signal,
    );
    await client.companies();
    await expect(client.openIssues('../../issues', 100)).rejects.toMatchObject({
      name: 'ForbiddenCallError',
    });
    expect(sent).toEqual(['GET /api/companies']);
  });
});
