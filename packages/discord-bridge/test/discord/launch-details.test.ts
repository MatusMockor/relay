import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BridgeHarness } from './support/bridge-harness';
import { checkCommand, discordMessage } from './support/interactions';
import type { ResponseView } from './support/response-view';

const TEXT = 'Export   padá\npri väčšom projekte';

let harness: BridgeHarness;

const launch = async (text: string): Promise<ResponseView> => {
  const picker = await harness.send(checkCommand(discordMessage('71', text)));
  return harness.launch(picker, 'Spustiť');
};

beforeEach(async () => {
  harness = new BridgeHarness();
  await harness.usedBefore();
  await harness.start();
});

afterEach(() => harness.stop());

describe('the description of a launch', () => {
  it('keeps a short text with the names of the project and the model', async () => {
    await launch(TEXT);

    expect([...harness.details.saved.values()]).toEqual([
      {
        requestKey: harness.launcher.requests[0]?.requestKey,
        excerpt: 'Export padá pri väčšom projekte',
        projectTitle: 'Projekt beta',
        modelLabel: 'Claude - opus',
      },
    ]);
  });

  it('is saved also for a launch that failed, cut to a short length', async () => {
    harness.launcher.outage = { reason: 'machine-offline', detail: '' };

    await launch('dlhá správa '.repeat(100));

    const [details] = harness.details.saved.values();
    expect(details?.excerpt).toMatch(/^dlhá správa .*\.\.\.$/);
    expect(details?.excerpt?.length).toBeLessThanOrEqual(160);
  });

  it('has no text when the message has none', async () => {
    await launch('');

    expect([...harness.details.saved.values()]).toMatchObject([{ excerpt: null }]);
  });

  it('does not stop the launch when it cannot be saved and logs no text', async () => {
    harness.details.refusal = new Error(TEXT);

    const result = await launch(TEXT);

    expect(result.text).toContain('Vlákno beží');
    expect(harness.log).toContainEqual({
      event: 'persistence-failed',
      step: 'details',
      failure: { name: 'Error', code: null, status: null },
    });
    expect(JSON.stringify(harness.log)).not.toContain('padá');
  });
});
