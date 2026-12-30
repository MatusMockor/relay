import { beforeEach, describe, expect, it } from 'vitest';
import { type BridgeHarness, deferred } from './support/bridge-harness';
import { checkCommand, discordMessage } from './support/interactions';
import { LiveBench, PROJECTS } from './support/live-bench';

const RETRY = 'Skúsiť znova';
const SIGN_IN = '`bin/agent-bridge t3-sign-in`';

describe('loading the picker', () => {
  let bench: LiveBench;
  let harness: BridgeHarness;

  beforeEach(async () => {
    bench = await LiveBench.start({ bridge: { deferAfterMs: 300 } });
    harness = bench.harness;
    await harness.usedBefore();
  });

  it('answers in time with a deferred private reply when data is slow', async () => {
    const gate = deferred();
    bench.t3.state.local.gate = gate.promise;
    const command = checkCommand(discordMessage('63', 'x'));

    const first = await harness.send(command);
    expect(first.body).toEqual({ type: 5, data: { flags: 64 } });

    gate.resolve();
    const edited = await harness.edited(command);
    expect(edited.body.flags).toBe(32768);
    expect(edited.selected('project')).toBe('Projekt beta');
  });

  it('offers a retry when T3 Code does not answer', async () => {
    await bench.t3.stop();
    const failed = await bench.open();
    expect(failed.text).toBe('Nepodarilo sa načítať stroje a projekty z T3 Code.');

    await bench.t3.listen();
    const view = await harness.press(failed, RETRY);

    expect(view.selected('project')).toBe('Projekt beta');
    expect(JSON.stringify(harness.log)).not.toContain(bench.t3.origin);
  });

  it('says how to sign in when T3 Code asks for it', async () => {
    bench.t3.revokeTokens();

    const refused = await bench.open();

    expect(refused.text).toContain(SIGN_IN);
    expect(refused.text).not.toContain('Nepodarilo sa načítať stroje');
    await bench.signIn();
    expect((await harness.press(refused, RETRY)).selected('project')).toBe('Projekt beta');
  });

  it('says how to sign in when T3 Code asks for it on another machine', async () => {
    const opened = await bench.open();
    bench.t3.revokeTokens();

    const refused = await harness.choose(opened, 'machine', 'Mac');

    expect(refused.text).toContain(SIGN_IN);
    await bench.signIn();
    expect((await harness.press(refused, RETRY)).selected('project')).toBe('Projekt beta');
  });

  it('keeps the sign-in problem when only the lists of a machine ask for it', async () => {
    bench.t3.failNext(PROJECTS, { type: 'http-status', status: 401, run: false });

    expect((await bench.open()).text).toContain(SIGN_IN);
  });
});
