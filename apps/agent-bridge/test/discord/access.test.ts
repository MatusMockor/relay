import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BridgeHarness } from './support/bridge-harness';
import {
  OWNER_ID,
  STRANGER_ID,
  checkCommand,
  click,
  discordMessage,
  selectCommand,
  unknownCommand,
} from './support/interactions';

const REFUSAL = 'Táto aplikácia je súkromná.';

describe('owner lock', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.start();
  });

  afterEach(() => harness.stop());

  it.each([
    ['another user in a server', { member: { user: { id: STRANGER_ID } } }, 'user'],
    ['another user in a DM', { member: undefined, user: { id: STRANGER_ID } }, 'user'],
    ['no user at all', { member: undefined }, 'user'],
    ['another application', { application_id: '100000000000000009' }, 'application'],
    [
      'another installation',
      { authorizing_integration_owners: { '1': STRANGER_ID } },
      'installation',
    ],
    ['no user installation', { authorizing_integration_owners: { '0': '1' } }, 'installation'],
  ])('refuses %s privately and logs only ids', async (_name, overrides, reason) => {
    const command = checkCommand(discordMessage('21', 'tajný text'), overrides);

    const view = await harness.send(command);

    expect(view.body).toMatchObject({ type: 4, data: { flags: 32832 } });
    expect(view.text).toBe(REFUSAL);
    expect(harness.log).toContainEqual(
      expect.objectContaining({ event: 'interaction-refused', interactionId: command.id, reason }),
    );
    expect(JSON.stringify(harness.log)).not.toContain('tajný');
  });

  it('refuses a stranger who clicks a picker or clears the selection', async () => {
    const added = await harness.send(selectCommand(discordMessage('22', 'a')));
    const picker = await harness.send(checkCommand(discordMessage('23', 'b')));
    const stranger = { member: { user: { id: STRANGER_ID } } };

    const start = await harness.send(click(picker.customId('start'), [], stranger));
    const clearId = added.button('Zrušiť výber').custom_id ?? '';
    const clear = await harness.send(click(clearId, [], stranger));

    expect([start.text, clear.text]).toEqual([REFUSAL, REFUSAL]);
    expect(harness.launcher.requests).toEqual([]);
    const next = await harness.send(selectCommand(discordMessage('24', 'c')));
    expect(next.text).toContain('Počet vybraných správ: 2');
  });

  it('accepts the owner in a direct message', async () => {
    const view = await harness.send(
      selectCommand(discordMessage('25', 'dm'), {
        member: undefined,
        guild_id: undefined,
        user: { id: OWNER_ID },
      }),
    );

    expect(view.text).toContain('Počet vybraných správ: 1');
  });

  it('answers unknown and malformed interactions privately', async () => {
    const unknown = await harness.send(unknownCommand(discordMessage('26', 'x')));
    const malformed = await harness.send(
      checkCommand(discordMessage('27', 'x', { author: undefined })),
    );

    expect(unknown.text).toBe('Tento príkaz nepoznám.');
    expect(malformed.text).toContain('nerozumiem');
    expect(malformed.body).toMatchObject({ type: 4, data: { flags: 32832 } });
  });

  it('survives a payload that is not an interaction', async () => {
    harness.discord.sendInteraction({ nonsense: true });
    await vi.waitFor(() => {
      expect(harness.log).toContainEqual({ event: 'interaction-malformed', interactionId: null });
    });

    const view = await harness.send(selectCommand(discordMessage('28', 'x')));
    expect(view.text).toContain('Počet vybraných správ: 1');
  });
});
