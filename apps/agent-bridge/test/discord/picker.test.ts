import { T3ClientError, type LaunchChoice } from '@relay/agent-launch';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DRAFT_TTL_MS } from '../../src/discord/draft/draft-store';
import { BridgeHarness, deferred } from './support/bridge-harness';
import { CHANNEL_ID, checkCommand, click, discordMessage } from './support/interactions';
import { LAPTOP, LOCAL, project } from './support/memory-agent-directory';
import type { ResponseView } from './support/response-view';

const FIELDS = ['project', 'machine', 'agent', 'action'];

const choice = (overrides: Partial<LaunchChoice> = {}): LaunchChoice => ({
  environmentId: LOCAL,
  projectId: 'alpha',
  instanceId: 'codex',
  model: 'gpt',
  action: 'propose',
  ...overrides,
});

describe('private picker', () => {
  let harness: BridgeHarness;

  beforeEach(async () => {
    harness = new BridgeHarness();
    await harness.start();
  });

  afterEach(() => harness.stop());

  const open = (text = 'prosím pozri'): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage('61', text)));

  const select = (view: ResponseView, field: string, label: string): Promise<ResponseView> =>
    harness.send(click(view.customId(field), [view.value(field, label)]));

  const selected = (view: ResponseView): (string | undefined)[] =>
    FIELDS.map((field) => view.selected(field));

  it('opens as one private message with the first available values', async () => {
    const view = await open();

    expect(view.body).toMatchObject({
      type: 4,
      data: { flags: 32832, allowed_mentions: { parse: [] } },
    });
    expect(selected(view)).toEqual(['Projekt beta', 'Linux', 'Claude Opus', 'Iba skontrolovať']);
    expect(view.text).toMatch(/Projekt[^]*Kde[^]*Agent[^]*Čo spraviť/);
    expect(view.options('machine').map(({ label }) => label)).toEqual(['Linux', 'Mac (offline)']);
    expect(view.options('action').map(({ label }) => label)).toEqual([
      'Iba skontrolovať',
      'Navrhnúť opravu',
      'Opraviť vo vlastnej vetve',
    ]);
    expect(view.button('Spustiť').disabled).toBe(false);
    expect(view.button('Spustiť a zapamätať pre tento kanál').disabled).toBe(false);
    expect(view.components.length).toBeLessThanOrEqual(40);
  });

  it('prefers the choice of the channel, then the last used one', async () => {
    await harness.preferences.saveLastUsed(choice({ projectId: 'beta', action: 'fix' }));
    expect(selected(await open())).toEqual([
      'Projekt beta',
      'Linux',
      'Codex GPT',
      'Opraviť vo vlastnej vetve',
    ]);

    await harness.preferences.remember('discord', CHANNEL_ID, choice());
    expect(selected(await open())).toEqual([
      'Projekt alpha',
      'Linux',
      'Codex GPT',
      'Navrhnúť opravu',
    ]);
  });

  it('uses the choice of the parent channel inside a thread', async () => {
    await harness.preferences.remember('discord', CHANNEL_ID, choice());
    const thread = { id: '400000000000000055', type: 11, name: 'v', parent_id: CHANNEL_ID };

    const view = await harness.send(checkCommand(discordMessage('62', 'x'), { channel: thread }));

    expect(view.selected('project')).toBe('Projekt alpha');
  });

  it('says which remembered values are gone and never offers a denied action', async () => {
    harness.directory.actionList = ['check'];
    await harness.preferences.remember(
      'discord',
      CHANNEL_ID,
      choice({ projectId: 'zmazany', action: 'fix' }),
    );

    const view = await open();

    expect(selected(view)).toEqual(['Projekt beta', 'Linux', 'Codex GPT', 'Iba skontrolovať']);
    expect(view.options('action')).toHaveLength(1);
    expect(view.text).toContain('Skontroluj: projekt, čo spraviť.');
  });

  it('falls back to an online machine when the remembered one is unknown', async () => {
    harness.directory.machineList.reverse();
    await harness.preferences.remember('discord', CHANNEL_ID, choice({ environmentId: 'preč' }));

    const view = await open();

    expect(view.selected('machine')).toBe('Linux');
    expect(view.text).toContain('Skontroluj: stroj, projekt.');
  });

  it('keeps every change selected in the next update', async () => {
    const opened = await open();
    const changedProject = await select(opened, 'project', 'Projekt alpha');
    const changedAgent = await select(changedProject, 'agent', 'Codex GPT');
    const view = await select(changedAgent, 'action', 'Navrhnúť opravu');

    expect(view.body.type).toBe(7);
    expect(selected(view)).toEqual(['Projekt alpha', 'Linux', 'Codex GPT', 'Navrhnúť opravu']);
  });

  it('finds the same repository after the machine changes', async () => {
    const opened = await open();
    const alpha = await select(opened, 'project', 'Projekt alpha');

    const view = await select(alpha, 'machine', 'Mac (offline)');

    expect(selected(view)).toEqual([
      'Projekt mac-alpha',
      'Mac (offline)',
      'Claude Opus',
      'Iba skontrolovať',
    ]);
    expect(view.text).not.toContain('Skontroluj');
  });

  it('warns when the other machine does not have the repository', async () => {
    const view = await select(await open(), 'machine', 'Mac (offline)');

    expect(view.selected('project')).toBe('Projekt mac-gamma');
    expect(view.text).toContain('Skontroluj: projekt.');
  });

  it('pages a long project list and keeps the hidden choice visible', async () => {
    harness.directory.projectLists.set(
      LOCAL,
      Array.from({ length: 60 }, (_, index) => project(LOCAL, String(index))),
    );
    const first = await open();
    expect(first.options('project')).toHaveLength(25);
    expect(first.selected('project')).toBe('Projekt 0');

    const second = await select(first, 'project', 'Ďalšie...');
    expect(second.options('project')).toHaveLength(25);
    expect(second.selected('project')).toBeUndefined();
    expect(second.text).toContain('Vybrané: Projekt 0');

    const third = await select(second, 'project', 'Ďalšie...');
    const picked = await select(third, 'project', 'Projekt 59');
    expect(picked.selected('project')).toBe('Projekt 59');
    expect(picked.options('project').map(({ label }) => label)).toContain('Predchádzajúce...');
  });

  it('keeps option texts within the Discord limits', async () => {
    harness.directory.projectLists.set(LOCAL, [
      project(LOCAL, 'p'.repeat(300), { title: 'ž'.repeat(300), repositoryKey: 'r'.repeat(300) }),
      project(LOCAL, 'prázdny', { title: ' ' }),
    ]);

    const [long, empty] = (await open()).options('project');

    expect(long?.label).toHaveLength(100);
    expect(long?.description).toHaveLength(100);
    expect(long?.value.length).toBeLessThanOrEqual(100);
    expect(empty?.label).toBe('(bez názvu)');
  });

  it('escapes and shortens the quoted message', async () => {
    const view = await open(`**x** <@123> @everyone [a](http://b)\n> c ${'d'.repeat(5000)}`);

    expect(view.text).toContain('\\*\\*x\\*\\* \\<\\@123\\> \\@everyone');
    expect(view.text).not.toContain('](');
    expect(view.text.length).toBeLessThan(4000);
  });

  it('disables the start when a machine has no project', async () => {
    harness.directory.projectLists.delete(LOCAL);

    const view = await open();

    expect(view.has('project')).toBe(false);
    expect(view.text).toContain('Na tomto stroji nie je žiadny projekt.');
    expect(view.button('Spustiť').disabled).toBe(true);
    const start = await harness.send(click(view.customId('start')));
    expect(start.has('machine')).toBe(true);
    expect(harness.launcher.requests).toEqual([]);
  });

  it('does not claim that an unreachable machine has no projects', async () => {
    harness.directory.projectLists.delete(LAPTOP);

    const view = await select(await open(), 'machine', 'Mac (offline)');

    expect(view.text).toContain('Stroj nie je dostupný a jeho zoznam zatiaľ nepoznám.');
    expect(view.button('Spustiť').disabled).toBe(true);
  });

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

  it('does not start with an old project while another machine is loading', async () => {
    const opened = await open();
    const gate = deferred();
    harness.directory.gate = gate.promise;
    const change = click(opened.customId('machine'), [opened.value('machine', 'Mac (offline)')]);
    expect((await harness.send(change)).body).toEqual({ type: 6 });

    const start = await harness.send(click(opened.customId('start')));
    expect(start.text).toContain('Načítavam projekty');
    expect(start.button('Spustiť').disabled).toBe(true);
    expect(harness.launcher.requests).toEqual([]);

    gate.resolve();
    expect((await harness.edited(change)).selected('project')).toBe('Projekt mac-gamma');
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

  it('expires after 14 minutes', async () => {
    const opened = await open();
    harness.clock.advance(DRAFT_TTL_MS - 1);
    expect((await select(opened, 'agent', 'Codex GPT')).has('start')).toBe(true);

    harness.clock.advance(1);
    const expired = await harness.send(click(opened.customId('start')));

    expect(expired.text).toBe('Tento výber už vypršal. Spusti príkaz na správe znova.');
    expect(harness.launcher.requests).toEqual([]);
  });

  it('ignores a value that is not on the list', async () => {
    const opened = await open();

    const view = await harness.send(click(opened.customId('project'), ['vymyslené']));
    const machine = await harness.send(click(opened.customId('machine'), [LAPTOP]));

    expect(selected(view)).toEqual(selected(opened));
    expect(selected(machine)).toEqual(selected(opened));
  });
});
