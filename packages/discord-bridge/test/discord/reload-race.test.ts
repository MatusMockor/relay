import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BridgeHarness, deferred } from './support/bridge-harness';
import { checkCommand, click, discordMessage } from './support/interactions';

describe('two reloads of one picker', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.start();
  });

  afterEach(() => harness.stop());

  it('ignores a slow reload that finishes after a newer one', async () => {
    harness.directory.failure = new Error('down');
    const failed = await harness.send(checkCommand(discordMessage('61', 'x')));
    const reloadId = failed.button('Skúsiť znova').custom_id ?? '';
    harness.directory.failure = null;
    const gate = deferred();
    harness.directory.gate = gate.promise;
    const slow = click(reloadId);
    await harness.send(slow);
    harness.directory.gate = Promise.resolve();
    const view = await harness.choose(
      await harness.send(click(reloadId)),
      'project',
      'Projekt alpha',
    );

    gate.resolve();

    expect((await harness.edited(slow)).selected('project')).toBe('Projekt alpha');
    expect(view.selected('project')).toBe('Projekt alpha');
  });
});
