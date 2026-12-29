import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BridgeHarness, deferred } from './support/bridge-harness';
import { checkCommand, click, discordMessage } from './support/interactions';
import { LOCAL, project } from './support/memory-agent-directory';
import type { ResponseView } from './support/response-view';

const CHANGED = 'Výber sa medzitým zmenil.';

describe('draft revisions', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.usedBefore();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const open = (): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage('91', 'prosím pozri')));

  it('puts the revision of the draft into every control', async () => {
    const opened = await open();
    const changed = await harness.send(click(opened.customId('action'), ['fix']));

    const revisions = (view: ResponseView): Set<string | undefined> =>
      new Set(
        view.components.flatMap(({ custom_id: id }) => (id === undefined ? [] : id.split(':')[2])),
      );
    expect(revisions(opened).size).toBe(1);
    expect(revisions(changed).size).toBe(1);
    expect(revisions(changed)).not.toEqual(revisions(opened));
  });

  it('refuses a change made on an old picker and shows the current one', async () => {
    const opened = await open();
    await harness.send(click(opened.customId('action'), ['fix']));

    const stale = await harness.send(click(opened.customId('action'), ['propose']));

    expect(stale.text).toContain(CHANGED);
    expect(stale.selected('action')).toBe('Opraviť vo vlastnej vetve');
  });

  it('answers one click after the other and in time while an update is late', async () => {
    const opened = await open();
    const gate = deferred();
    const change = click(opened.customId('action'), ['fix']);
    harness.discord.override = async ({ path }) => {
      await (path.includes(change.id) ? gate.promise : undefined);
      return null;
    };
    harness.discord.sendInteraction(change.payload);
    await harness.response(change);

    const start = click(opened.customId('start'));
    expect((await harness.send(start)).body).toEqual({ type: 6 });
    expect(harness.discord.edits(start.token)).toHaveLength(0);
    gate.resolve();

    const refused = await harness.edited(start);
    expect(refused.text).toContain(CHANGED);
    expect(refused.selected('action')).toBe('Opraviť vo vlastnej vetve');
    expect(harness.launcher.requests).toEqual([]);
  });

  it('keeps the accepted request when an old reload ends during the launch', async () => {
    harness.directory.failure = new Error('down');
    const failed = await open();
    const reloadId = failed.button('Skúsiť znova').custom_id ?? '';
    harness.directory.failure = null;
    const slowLoad = deferred();
    harness.directory.gate = slowLoad.promise;
    const slow = click(reloadId);
    await harness.send(slow);
    harness.directory.gate = Promise.resolve();
    const picker = await harness.send(click(reloadId));
    const launch = deferred();
    harness.launcher.gate = launch.promise;
    harness.launcher.outage = { reason: 'unavailable', detail: '' };
    const start = click(picker.customId('start'));
    await harness.send(start);

    harness.directory.projectLists.set(LOCAL, [project(LOCAL, 'iny')]);
    slowLoad.resolve();
    expect((await harness.edited(slow)).text).toBe('Spúšťam...');
    launch.resolve();
    const unavailable = await harness.edited(start);
    harness.launcher.outage = null;
    const retry = click(unavailable.button('Skúsiť znova').custom_id ?? '');
    await harness.send(retry);
    await harness.edited(retry);

    const [first, second] = harness.launcher.requests;
    expect(first?.choice.projectId).toBe('beta');
    expect(second).toEqual(first);
    expect(harness.launcher.threads.size).toBe(1);
  });

  it('refuses an old retry button', async () => {
    harness.launcher.outage = { reason: 'unavailable', detail: '' };
    const start = click((await open()).customId('start'));
    await harness.send(start);
    const failed = await harness.edited(start);
    const retryId = failed.button('Skúsiť znova').custom_id ?? '';
    const retry = click(retryId);
    await harness.send(retry);
    await harness.edited(retry);

    const stale = await harness.send(click(retryId));

    expect(stale.button('Skúsiť znova').custom_id).not.toBe(retryId);
    expect(harness.launcher.requests).toHaveLength(2);
  });
});
