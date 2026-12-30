import type { SlackStub } from '@relay/config/test-infra';
import { ReauthorizationRequiredError } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type LiveHarness, messageEvent, startLiveHarness } from './support/live-harness';
import { slackUser } from './support/slack';

const authorization = (memberId: string, workspaceId: string) => ({
  enterprise_id: 'E0ACME',
  team_id: workspaceId,
  user_id: memberId,
  is_bot: false,
});

describe('SlackChatProvider live audience', () => {
  let live: LiveHarness;
  let stub: SlackStub;

  beforeEach(async () => {
    live = await startLiveHarness();
    stub = live.stub;
  });

  afterEach(async () => {
    await live.close();
  });

  it('stops for good when the tokens are revoked', async () => {
    const listener = await live.open();

    stub.socket.sendEvent({ type: 'tokens_revoked', tokens: { oauth: ['U0OWNER'] } }, 'Ev1', {
      authorizations: undefined,
    });

    await vi.waitFor(() => {
      expect(listener.closed[0]).toBeInstanceOf(ReauthorizationRequiredError);
      expect(stub.socket.connectionCount).toBe(0);
    });
  });

  it('ignores a revoked token and an event of somebody else', async () => {
    const listener = await live.open();

    stub.socket.sendEvent({ type: 'tokens_revoked', tokens: { oauth: ['U1ALICE'] } });
    stub.socket.sendEvent({ type: 'emoji_changed' }, 'EvForeign', {
      authorizations: [authorization('U1ALICE', 'T0ACME')],
    });
    stub.socket.sendEvent({ type: 'user_change', user: slackUser('U1ALICE', 'Alica') });

    await vi.waitFor(() => {
      expect(listener.events).toEqual([{ type: 'membersChanged', memberId: 'U1ALICE' }]);
    });
    expect(listener.closed).toEqual([]);
  });

  it.each([
    ['another workspace of the same person', [authorization('U0OWNER', 'T0OTHER')]],
    ['an unknown workspace', [{ user_id: 'U0OWNER' }]],
    ['nobody', []],
    ['an unreadable viewer', 'U0OWNER'],
    ['a missing viewer', undefined],
  ])('drops an event authorized for %s', async (_name, authorizations) => {
    const listener = await live.open();

    const refused = stub.socket.sendEvent(messageEvent(1), 'EvForeign', { authorizations });
    stub.socket.sendEvent({ type: 'emoji_changed' });

    await vi.waitFor(() => {
      expect(listener.events).toEqual([{ type: 'emojiChanged' }]);
    });
    expect(stub.socket.acknowledged).toContain(refused);
    expect(stub.requestsTo('conversations.info')).toEqual([]);
  });

  it('accepts a message of a shared channel that comes from another workspace', async () => {
    const listener = await live.open();

    stub.socket.sendEvent(messageEvent(1), 'EvShared', {
      team_id: 'T0PARTNER',
      is_ext_shared_channel: true,
      context_team_id: 'T0PARTNER',
    });

    await vi.waitFor(() => {
      expect(listener.events.at(-1)).toMatchObject({ type: 'message', change: 'created' });
    });
  });

  it('survives the removal of the app from another workspace', async () => {
    const listener = await live.open();
    const elsewhere = { team_id: 'T0OTHER', authorizations: undefined };

    stub.socket.sendEvent({ type: 'app_uninstalled' }, 'Ev1', elsewhere);
    stub.socket.sendEvent(
      { type: 'tokens_revoked', tokens: { oauth: ['U0OWNER'] } },
      'Ev2',
      elsewhere,
    );
    stub.socket.sendRaw({
      envelope_id: 'limited',
      type: 'events_api',
      payload: { type: 'app_rate_limited', team_id: 'T0OTHER' },
    });
    stub.socket.sendEvent({ type: 'emoji_changed' });

    await vi.waitFor(() => {
      expect(listener.events).toEqual([{ type: 'emojiChanged' }]);
    });
    expect(listener.closed).toEqual([]);
  });
});
