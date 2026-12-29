import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import { ReauthorizationRequiredError, ValidationError } from '@relay/engine';
import type { ChatCredentials } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createChatProviderRegistry } from '../src';
import { accessOf, providerFor } from './support/slack';

describe('SlackChatProvider verification', () => {
  let stub: SlackStub;

  beforeEach(async () => {
    stub = await startSlackStub();
  });

  afterEach(async () => {
    await stub.close();
  });

  it('is registered for Slack', () => {
    expect(createChatProviderRegistry().get('slack')?.kind).toBe('slack');
  });

  it('verifies both tokens and describes the account', async () => {
    stub.team.icon = 'https://icons.slack.test/acme.png';

    expect(await providerFor(stub).verify(accessOf(stub).credentials)).toEqual({
      connectionId: 'slack_T0ACME_U0OWNER',
      externalWorkspaceId: 'T0ACME',
      workspaceName: 'Acme',
      workspaceUrl: 'https://acme.slack.test/',
      workspaceIconUrl: 'https://icons.slack.test/acme.png',
      selfMemberId: 'U0OWNER',
      selfName: 'Olívia',
      canWrite: true,
    });
    expect(stub.requestsTo('apps.connections.open')).toHaveLength(1);
  });

  it('reports a read-only token and survives missing optional scopes', async () => {
    stub.self.scopes.splice(0, stub.self.scopes.length, 'channels:read', 'chat:writer');
    const missing = { status: 200, body: { ok: false, error: 'missing_scope' } };
    stub.failNext('team.info', missing);
    stub.failNext('users.info', missing);

    expect(await providerFor(stub).verify(accessOf(stub).credentials)).toMatchObject({
      canWrite: false,
      workspaceIconUrl: null,
      selfName: 'owner',
    });
  });

  it('fails when the token is revoked during verification', async () => {
    stub.failNext('users.info', { status: 200, body: { ok: false, error: 'token_revoked' } });

    await expect(providerFor(stub).verify(accessOf(stub).credentials)).rejects.toThrow(
      ReauthorizationRequiredError,
    );
  });

  it.each([
    { userToken: 'xoxc-browser', appToken: 'xapp-1' },
    { userToken: 'xoxb-bot', appToken: 'xapp-1' },
    { userToken: 'xoxp-user', appToken: 'xoxp-user' },
  ])('refuses the wrong kind of token without a request %#', async (tokens) => {
    const credentials: ChatCredentials = { provider: 'slack', ...tokens };

    await expect(providerFor(stub).verify(credentials)).rejects.toThrow(ValidationError);
    expect(stub.requests).toEqual([]);
  });

  it('refuses a rejected app token', async () => {
    const credentials = { ...accessOf(stub).credentials, appToken: 'xapp-other' };

    await expect(providerFor(stub).verify(credentials)).rejects.toThrow(
      ReauthorizationRequiredError,
    );
  });
});
