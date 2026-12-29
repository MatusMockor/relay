import { T3ClientError } from '@relay/agent-launch';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BridgeHarness, deferred } from './support/bridge-harness';
import { checkCommand, click, discordMessage } from './support/interactions';
import type { ResponseView } from './support/response-view';

describe('loading the picker', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.usedBefore();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const open = (text = 'prosím pozri'): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage('61', text)));

  const select = (view: ResponseView, field: string, label: string): Promise<ResponseView> =>
    harness.send(click(view.customId(field), [view.value(field, label)]));

  it('answers in time with a deferred private reply when data is slow', async () => {
    const gate = deferred();
    harness.directory.gate = gate.promise;
    const command = checkCommand(discordMessage('63', 'x'));

    const first = await harness.send(command);
    expect(first.body).toEqual({ type: 5, data: { flags: 64 } });

    gate.resolve();
    const edited = await harness.edited(command);
    expect(edited.body.flags).toBe(32768);
    expect(edited.selected('project')).toBe('Projekt beta');
  });

  it('offers a retry when T3 Code does not answer', async () => {
    harness.directory.failure = new Error('ECONNREFUSED tajný detail');
    const failed = await open();
    expect(failed.text).toBe('Nepodarilo sa načítať stroje a projekty z T3 Code.');

    harness.directory.failure = null;
    const view = await harness.send(click(failed.button('Skúsiť znova').custom_id ?? ''));

    expect(view.selected('project')).toBe('Projekt beta');
    expect(JSON.stringify(harness.log)).not.toContain('tajný');
  });

  it.each(['open', 'machine'])(
    'says how to sign in when T3 Code asks for it on %s',
    async (step) => {
      const opened = await open();
      harness.directory.failure = new T3ClientError({ kind: 'sign-in-required' }, 'revoked');

      const view =
        step === 'open' ? await open() : await select(opened, 'machine', 'Mac (offline)');

      expect(view.text).toContain('`bin/agent-bridge t3-sign-in`');
      expect(view.text).not.toContain('Nepodarilo sa načítať stroje');
      harness.directory.failure = null;
      const signedIn = await harness.send(click(view.button('Skúsiť znova').custom_id ?? ''));
      expect(signedIn.selected('project')).toBe('Projekt beta');
    },
  );

  it('keeps the sign-in problem when only the lists of a machine ask for it', async () => {
    harness.directory.listFailure = new T3ClientError({ kind: 'sign-in-required' }, 'expired');

    expect((await open()).text).toContain('`bin/agent-bridge t3-sign-in`');
  });

  it('ignores a slow reload that finishes after a newer one', async () => {
    harness.directory.failure = new Error('down');
    const failed = await open();
    const reloadId = failed.button('Skúsiť znova').custom_id ?? '';
    harness.directory.failure = null;
    const gate = deferred();
    harness.directory.gate = gate.promise;
    const slow = click(reloadId);
    await harness.send(slow);
    harness.directory.gate = Promise.resolve();
    const view = await select(await harness.send(click(reloadId)), 'project', 'Projekt alpha');

    gate.resolve();

    expect((await harness.edited(slow)).selected('project')).toBe('Projekt alpha');
    expect(view.selected('project')).toBe('Projekt alpha');
  });
});
