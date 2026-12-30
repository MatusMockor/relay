import type { LaunchFailureReason } from '@relay/agent-launch';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DRAFT_TTL_MS } from '../../src/discord/draft/draft-store';
import { BridgeHarness, deferred } from './support/bridge-harness';
import {
  CHANNEL_ID,
  GUILD_ID,
  checkCommand,
  click,
  discordMessage,
  selectCommand,
  type SentInteraction,
} from './support/interactions';
import { LOCAL } from './support/memory-agent-directory';
import { threadUrl } from './support/memory-agent-launcher';
import type { ResponseView } from './support/response-view';

const SECRET_TEXT = 'dôverný obsah správy';

describe('starting a thread', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.usedBefore();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const open = (): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage('71', SECRET_TEXT)));

  const press = async (customId: string): Promise<SentInteraction> => {
    const pressed = click(customId);
    await harness.send(pressed);
    return pressed;
  };

  it('shows progress at once and then the link in the same message', async () => {
    const gate = deferred();
    harness.launcher.gate = gate.promise;
    const picker = await open();

    const start = click(picker.customId('start'));
    const progress = await harness.send(start);

    expect(progress.body.type).toBe(7);
    expect(progress.text).toBe('Spúšťam...');
    expect(progress.components).toHaveLength(1);
    expect(harness.discord.edits(start.token)).toHaveLength(0);

    gate.resolve();
    const result = await harness.edited(start);
    expect(result.text).toBe('Vlákno beží v projekte Projekt beta.');
    expect(result.button('Otvoriť vlákno').url).toBe(threadUrl(LOCAL, 'thread-1'));
  });

  it('hands over the complete request', async () => {
    const picker = await open();

    await harness.edited(await press(picker.customId('start')));

    expect(harness.launcher.requests).toEqual([
      {
        requestKey: expect.stringMatching(/^[0-9a-f]{64}$/) as string,
        container: {
          kind: 'discord',
          workspaceId: GUILD_ID,
          containerId: CHANNEL_ID,
          name: 'general',
          url: `https://discord.com/channels/${GUILD_ID}/${CHANNEL_ID}`,
        },
        messages: [
          expect.objectContaining({
            id: '71',
            text: SECRET_TEXT,
            url: `https://discord.com/channels/${GUILD_ID}/${CHANNEL_ID}/71`,
          }),
        ],
        choice: {
          environmentId: LOCAL,
          projectId: 'beta',
          folderPath: null,
          instanceId: 'claude',
          model: 'opus',
          action: 'check',
        },
        note: null,
      },
    ]);
  });

  it('saves the last choice and the archive, and the channel only on request', async () => {
    const changed = await harness.choose(await open(), 'action', 'Navrhnúť opravu');
    await harness.edited(await press(changed.customId('start')));
    await expect(harness.preferences.lastUsed()).resolves.toMatchObject({
      projectId: 'beta',
      action: 'propose',
    });
    await expect(harness.preferences.forContainer('discord', CHANNEL_ID)).resolves.toBeNull();
    await expect(harness.archive.search('dôverný', 5)).resolves.toHaveLength(1);

    await harness.edited(await press((await open()).customId('start-anyway-remember')));
    await expect(harness.preferences.forContainer('discord', CHANNEL_ID)).resolves.toMatchObject({
      projectId: 'beta',
    });
  });

  it('starts one thread for a double click', async () => {
    const gate = deferred();
    harness.launcher.gate = gate.promise;
    const picker = await open();
    const first = click(picker.customId('start'));
    const second = click(picker.customId('start-remember'));

    harness.discord.sendInteraction(first.payload);
    harness.discord.sendInteraction(second.payload);

    expect((await harness.response(second)).body).toEqual({ type: 6 });
    gate.resolve();
    await harness.edited(first);
    const late = await harness.send(click(picker.customId('start')));
    expect(late.text).toBe('Vlákno beží v projekte Projekt beta.');
    expect(harness.launcher.requests).toHaveLength(1);
    expect(harness.discord.edits(second.token)).toHaveLength(0);
  });

  it.each<[LaunchFailureReason, string]>([
    ['sign-in-required', '`bin/agent-bridge t3-sign-in`'],
    ['machine-offline', 'Vybraný stroj je offline'],
    ['machine-expired', 'Prepojenie s vybraným strojom vypršalo'],
    ['project-missing', 'Projekt sa na vybranom stroji nenašiel'],
    ['agent-unavailable', 'Vybraný agent alebo model nie je dostupný'],
    ['access-denied', 'nemá oprávnenie na túto akciu'],
  ])('explains the failure %s and offers a retry', async (reason, text) => {
    harness.launcher.outage = { reason, detail: 'internal english detail' };

    const changed = await harness.choose(await open(), 'action', 'Navrhnúť opravu');
    const result = await harness.edited(await press(changed.customId('start')));

    expect(result.text).toContain(text);
    expect(result.text).not.toContain('english');
    expect(result.button('Skúsiť znova').custom_id).toMatch(/:retry$/);
    await expect(harness.preferences.lastUsed()).resolves.toMatchObject({ action: 'check' });
  });

  it('adds the reason T3 Code gave when it did not start the thread', async () => {
    harness.launcher.outage = { reason: 'unavailable', detail: 'T3 Code to odmietol: **chyba**' };

    const result = await harness.edited(await press((await open()).customId('start')));

    expect(result.text).toBe(
      'Vlákno sa nepodarilo spustiť. Skús to znova o chvíľu.\nT3 Code to odmietol\\: \\*\\*chyba\\*\\*',
    );
    expect(result.button('Skúsiť znova').custom_id).toMatch(/:retry$/);
  });

  it('retries with the same request key and still remembers the channel', async () => {
    const { launcher, preferences } = harness;
    launcher.outage = { reason: 'unavailable', detail: '' };
    const failed = await harness.edited(await press((await open()).customId('start-remember')));
    launcher.outage = null;

    const result = await harness.edited(await press(failed.button('Skúsiť znova').custom_id ?? ''));

    expect(result.text).toContain('Vlákno beží');
    expect(launcher.requests).toHaveLength(2);
    expect(launcher.requests[1]).toEqual(launcher.requests[0]);
    await expect(preferences.forContainer('discord', CHANNEL_ID)).resolves.toMatchObject({
      projectId: 'beta',
    });
  });

  it('finds the thread again when the first reply was lost', async () => {
    const { launcher } = harness;
    launcher.loseReply = new Error(SECRET_TEXT);
    const unsure = await harness.edited(await press((await open()).customId('start')));
    expect(unsure.text).toContain('Toto zadanie možno už beží');
    expect(JSON.stringify(harness.log)).not.toContain(SECRET_TEXT);

    const found = await harness.send(click(unsure.button('Overiť znova').custom_id ?? ''));

    expect(found.button('Otvoriť vlákno').url).toBe(threadUrl(LOCAL, 'thread-1'));
    expect(launcher.threads.size).toBe(1);
  });

  it('uses a new request key for a new picker on the same message', async () => {
    await harness.edited(await press((await open()).customId('start')));
    await harness.edited(await press((await open()).customId('start-anyway')));

    const keys = harness.launcher.requests.map(({ requestKey }) => requestKey);
    expect(new Set(keys).size).toBe(2);
  });

  it('delivers the result of a launch that outlives the draft', async () => {
    const gate = deferred();
    harness.launcher.gate = gate.promise;
    const start = await press((await open()).customId('start'));

    harness.clock.advance(DRAFT_TTL_MS);
    await open();
    gate.resolve();

    expect((await harness.edited(start)).text).toContain('Vlákno beží');
  });

  it('keeps the selection when the launch fails', async () => {
    await harness.send(selectCommand(discordMessage('70', 'a')));
    harness.launcher.outage = { reason: 'machine-offline', detail: '' };

    await harness.edited(await press((await open()).customId('start')));

    const added = await harness.send(selectCommand(discordMessage('72', 'b')));
    expect(added.text).toContain('Počet vybraných správ: 2');
  });

  it('keeps the target when it was selected for another task meanwhile', async () => {
    const gate = deferred();
    harness.launcher.gate = gate.promise;
    const start = await press((await open()).customId('start'));
    await harness.send(selectCommand(discordMessage('71', SECRET_TEXT)));
    gate.resolve();
    await harness.edited(start);

    const added = await harness.send(selectCommand(discordMessage('72', 'b')));

    expect(added.text).toContain('Počet vybraných správ: 2');
  });

  it('keeps a message selected again while the first launch was running', async () => {
    const gate = deferred();
    harness.launcher.gate = gate.promise;
    await harness.send(selectCommand(discordMessage('70', 'prvá verzia')));
    const start = await press((await open()).customId('start'));
    await harness.send(selectCommand(discordMessage('70', 'upravená verzia')));
    gate.resolve();
    await harness.edited(start);

    const added = await harness.send(selectCommand(discordMessage('72', 'b')));

    expect(added.text).toContain('Počet vybraných správ: 2');
  });
});
