import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BridgeHarness, deferred } from './support/bridge-harness';
import type { FakeReply } from './support/fake-discord';
import {
  checkCommand,
  click,
  discordMessage,
  selectCommand,
  type SentInteraction,
} from './support/interactions';

const OTHER_CHANNEL = { channel: { id: '400000000000000099', type: 0, name: 'iny' } };
const UNKNOWN: FakeReply = { status: 404, body: { code: 10062, message: 'Unknown interaction' } };
const DEFERRED_REPLY = 5;

describe('the order of changes in one channel', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.usedBefore();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const holdAnswer = async (held: SentInteraction): Promise<(reply: FakeReply) => void> => {
    const gate = deferred();
    let answer: FakeReply = null;
    harness.discord.override = async ({ path }) => {
      if (!path.includes(held.id)) {
        return null;
      }
      await gate.promise;
      return answer;
    };
    harness.discord.sendInteraction(held.payload);
    await harness.response(held);
    return (reply) => {
      answer = reply;
      gate.resolve();
    };
  };

  it('opens a picker only after Discord confirmed or refused the last message', async () => {
    const release = await holdAnswer(selectCommand(discordMessage('43', 'a')));
    const check = checkCommand(discordMessage('44', 'b'));

    const first = await harness.send(check);
    expect(first.body.type).toBe(DEFERRED_REPLY);
    expect(harness.discord.edits(check.token)).toHaveLength(0);
    release(UNKNOWN);

    expect((await harness.edited(check)).text).toContain('Počet správ: 1');
  });

  it('puts a message confirmed late into the picker opened after it', async () => {
    const release = await holdAnswer(selectCommand(discordMessage('43', 'a')));
    const check = checkCommand(discordMessage('44', 'b'));
    await harness.send(check);

    release(null);

    expect((await harness.edited(check)).text).toContain('Počet správ: 2');
  });

  it('answers a waiting command in time and counts it in its turn', async () => {
    const release = await holdAnswer(selectCommand(discordMessage('43', 'a')));
    const next = selectCommand(discordMessage('44', 'b'));

    expect((await harness.send(next)).body).toEqual({ type: 5, data: { flags: 64 } });
    release(UNKNOWN);

    expect((await harness.edited(next)).text).toBe('Počet vybraných správ: 1');
  });

  it('forgets a waiting message whose late answer failed', async () => {
    const release = await holdAnswer(selectCommand(discordMessage('43', 'a')));
    const next = selectCommand(discordMessage('44', 'b'));
    await harness.send(next);
    harness.discord.override = ({ method }) => (method === 'PATCH' ? UNKNOWN : null);
    release(null);
    await harness.edited(next);
    harness.discord.override = () => null;

    const picker = await harness.send(checkCommand(discordMessage('45', 'c')));

    expect(picker.text).toContain('Počet správ: 2');
  });

  it('does not bring back messages a launch used while the clearing was refused', async () => {
    const selected = await harness.send(selectCommand(discordMessage('43', 'a')));
    const picker = await harness.send(checkCommand(discordMessage('44', 'b')));
    const clear = click(selected.button('Zrušiť výber').custom_id ?? '');
    const release = await holdAnswer(clear);
    const start = click(picker.customId('start'));
    await harness.send(start);
    await vi.waitFor(() => {
      expect(harness.log.map(({ event }) => event)).toContain('launch-started');
    });
    release(UNKNOWN);
    await harness.edited(start);

    const next = await harness.send(selectCommand(discordMessage('45', 'c')));

    expect(next.text).toBe('Počet vybraných správ: 1');
  });

  it('does not hold back another channel', async () => {
    const release = await holdAnswer(selectCommand(discordMessage('43', 'a')));

    const elsewhere = await harness.send(selectCommand(discordMessage('44', 'b'), OTHER_CHANNEL));

    expect(elsewhere.text).toBe('Počet vybraných správ: 1');
    release(null);
  });
});
