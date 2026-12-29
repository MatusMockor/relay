import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SELECTION_TTL_MS } from '../../src/discord/selection/message-selection';
import { BridgeHarness } from './support/bridge-harness';
import { checkCommand, click, discordMessage, selectCommand } from './support/interactions';

const OTHER_CHANNEL = { channel: { id: '400000000000000099', type: 0, name: 'iny' } };

describe('message selection', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.usedBefore();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const launchedIds = async (targetId: string): Promise<string[]> => {
    const picker = await harness.send(checkCommand(discordMessage(targetId, 'cieľ')));
    const start = click(picker.customId('start'));
    await harness.send(start);
    await harness.edited(start);
    return harness.launcher.requests.at(-1)?.messages.map(({ id }) => id) ?? [];
  };

  it('counts messages of one channel without duplicates', async () => {
    await harness.send(selectCommand(discordMessage('31', 'a')));
    await harness.send(selectCommand(discordMessage('31', 'a')));
    const second = await harness.send(selectCommand(discordMessage('32', 'b')));
    const elsewhere = await harness.send(selectCommand(discordMessage('33', 'c'), OTHER_CHANNEL));

    expect(second.text).toBe('Počet vybraných správ: 2');
    expect(second.body.data?.flags).toBe(32832);
    expect(elsewhere.text).toContain('Počet vybraných správ: 1');
  });

  it('launches the selection of the same channel, oldest first, target once', async () => {
    await harness.send(selectCommand(discordMessage('300', 'c')));
    await harness.send(selectCommand(discordMessage('99', 'a')));
    await harness.send(selectCommand(discordMessage('200', 'b')));
    await harness.send(selectCommand(discordMessage('150', 'x'), OTHER_CHANNEL));

    await expect(launchedIds('200')).resolves.toEqual(['99', '200', '300']);
    await expect(launchedIds('400')).resolves.toEqual(['400']);
  });

  it('is cleared by its button', async () => {
    const added = await harness.send(selectCommand(discordMessage('41', 'a')));

    const cleared = await harness.send(click(added.button('Zrušiť výber').custom_id ?? ''));

    expect(cleared.body.type).toBe(7);
    expect(cleared.text).toBe('Výber je zrušený.');
    await expect(launchedIds('42')).resolves.toEqual(['42']);
  });

  it('is not cleared by a button of an earlier selection', async () => {
    const earlier = await harness.send(selectCommand(discordMessage('41', 'a')));
    await harness.press(earlier, 'Zrušiť výber');
    await harness.send(selectCommand(discordMessage('42', 'b')));

    const refused = await harness.press(earlier, 'Zrušiť výber');

    expect(refused.text).toBe('Výber sa medzitým zmenil.\nPočet vybraných správ: 1');
    await expect(launchedIds('43')).resolves.toEqual(['42', '43']);
  });

  it('is cleared only by the button of its latest state', async () => {
    const first = await harness.send(selectCommand(discordMessage('41', 'a')));
    await harness.send(selectCommand(discordMessage('42', 'b')));

    const refused = await harness.press(first, 'Zrušiť výber');
    expect(refused.text).toContain('Počet vybraných správ: 2');
    const cleared = await harness.press(refused, 'Zrušiť výber');

    expect(cleared.text).toBe('Výber je zrušený.');
    expect((await harness.press(refused, 'Zrušiť výber')).text).toBe('Výber je už prázdny.');
    await expect(launchedIds('43')).resolves.toEqual(['43']);
  });

  it('forgets a message when Discord did not accept the command', async () => {
    const added = await harness.send(selectCommand(discordMessage('43', 'a')));
    const failure = { status: 404, body: { code: 10062, message: 'Unknown interaction' } };
    harness.discord.override = ({ path }) => (path.endsWith('/callback') ? failure : null);
    await harness.send(selectCommand(discordMessage('44', 'b')));
    await harness.press(added, 'Zrušiť výber');
    await vi.waitFor(() => {
      expect(harness.log.filter(({ event }) => event === 'interaction-failed')).toHaveLength(2);
    });
    harness.discord.override = () => null;

    await expect(launchedIds('45')).resolves.toEqual(['43', '45']);
  });

  it('expires', async () => {
    await harness.send(selectCommand(discordMessage('51', 'a')));

    harness.clock.advance(SELECTION_TTL_MS);

    await expect(launchedIds('52')).resolves.toEqual(['52']);
  });

  it('stops at twenty messages', async () => {
    for (let index = 0; index < 20; index += 1) {
      await harness.send(selectCommand(discordMessage(String(1000 + index), 'a')));
    }

    const full = await harness.send(selectCommand(discordMessage('2000', 'b')));

    expect(full.text).toContain('Výber je plný');
    expect(full.text).toContain('Počet vybraných správ: 20');
  });
});
