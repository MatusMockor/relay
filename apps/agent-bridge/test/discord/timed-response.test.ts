import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TimedResponse } from '../../src/discord/interaction/timed-response';
import { createGuardedRest } from '../../src/discord/rest/guarded-rest';
import { InteractionApi, type InteractionHandle } from '../../src/discord/rest/interaction-api';
import { interactionRoutes } from '../../src/discord/rest/route-policy';
import { textBlock } from '../../src/discord/view/components';
import { FakeDiscord } from './support/fake-discord';
import { APPLICATION_ID } from './support/interactions';

const DEFER_AFTER_MS = 1_200;
const DISCORD_LIMIT_MS = 3_000;
const DEFERRED_REPLY = 5;
const VIEW = [textBlock('Hotovo')];

const arrivedAgo = (milliseconds: number): InteractionHandle => ({
  id: '1',
  token: 'interaction-token',
  receivedAt: performance.now() - milliseconds,
});

const neverAnswer = (): Promise<never> => new Promise(() => undefined);

describe('TimedResponse', () => {
  const discord = new FakeDiscord();

  beforeEach(() => discord.listen());
  afterEach(() => discord.close());

  const responses = (): TimedResponse => {
    const policy = interactionRoutes(APPLICATION_ID);
    const rest = createGuardedRest({ token: 'fake', apiUrl: discord.apiUrl, policy });
    return new TimedResponse(new InteractionApi(rest, APPLICATION_ID), DEFER_AFTER_MS);
  };

  it('counts the time an interaction already waited before it defers', async () => {
    const interaction = arrivedAgo(DEFER_AFTER_MS - 100);
    const startedAt = performance.now();

    await responses().reply(
      interaction,
      delay(600).then(() => VIEW),
    );

    const [callback] = discord.callbacks('1');
    expect(callback?.body).toMatchObject({ type: DEFERRED_REPLY });
    expect(discord.edits('interaction-token')).toHaveLength(1);
    expect(performance.now() - startedAt).toBeLessThan(DEFER_AFTER_MS);
  });

  it('gives up on a silent Discord before its limit, also after a late defer', async () => {
    discord.override = neverAnswer;
    const interaction = arrivedAgo(0);

    await expect(responses().reply(interaction, neverAnswer())).rejects.toThrow();

    const waited = performance.now() - interaction.receivedAt;
    expect(waited).toBeGreaterThan(DEFER_AFTER_MS);
    expect(waited).toBeLessThan(DISCORD_LIMIT_MS);
  });
});
