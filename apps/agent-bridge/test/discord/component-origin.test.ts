import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BridgeHarness } from './support/bridge-harness';
import {
  PRIVATE_MESSAGE_FLAGS,
  checkCommand,
  click,
  discordMessage,
  selectCommand,
} from './support/interactions';

const PUBLIC_FLAGS = 32768;
const REFUSAL = 'Tento výber sa dá ovládať iba v súkromnej správe a v kanáli, kde vznikol.';

describe('the message a click comes from', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.usedBefore();
    await harness.start();
  });

  afterEach(() => harness.stop());

  it.each([
    ['a public message', { message: { id: '1', flags: PUBLIC_FLAGS } }, 'public-message'],
    ['a message without flags', { message: { id: '1' } }, 'public-message'],
    ['no message', { message: undefined }, 'public-message'],
    ['another channel', { channel: { id: '400000000000000099', type: 0 } }, 'foreign-channel'],
  ])('changes nothing for a click from %s', async (_name, origin, reason) => {
    const picker = await harness.send(checkCommand(discordMessage('81', 'x')));

    const change = click(picker.customId('action'), ['fix'], origin);
    const changed = await harness.send(change);
    const started = await harness.send(click(picker.customId('start'), [], origin));

    for (const answer of [changed, started]) {
      expect(answer.body).toMatchObject({ type: 4, data: { flags: PRIVATE_MESSAGE_FLAGS } });
      expect(answer.text).toBe(REFUSAL);
    }
    expect(harness.launcher.requests).toEqual([]);
    expect(harness.log).toContainEqual({
      event: 'component-refused',
      interactionId: change.id,
      reason,
    });
    const start = click(picker.customId('start'));
    await harness.send(start);
    await harness.edited(start);
    expect(harness.launcher.requests[0]?.choice.action).toBe('check');
  });

  it('does not clear the selection or touch an expired picker on a public message', async () => {
    const origin = { message: { id: '1', flags: PUBLIC_FLAGS } };
    const selected = await harness.send(selectCommand(discordMessage('82', 'a')));
    const clearId = selected.button('Zrušiť výber').custom_id ?? '';

    const cleared = await harness.send(click(clearId, [], origin));
    const expired = await harness.send(click('pick:aaaaaaaaaaaaaaaa:1:start', [], origin));

    expect([cleared.body.type, expired.body.type]).toEqual([4, 4]);
    const added = await harness.send(selectCommand(discordMessage('83', 'b')));
    expect(added.text).toContain('Počet vybraných správ: 2');
  });
});
