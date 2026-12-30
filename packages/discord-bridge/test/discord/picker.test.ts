import { beforeEach, describe, expect, it } from 'vitest';
import { DRAFT_TTL_MS } from '../../src/discord/draft/draft-store';
import type { BridgeHarness } from './support/bridge-harness';
import { CHANNEL_ID, checkCommand, click, discordMessage } from './support/interactions';
import { launchChoice } from './support/launch-choice';
import { LiveBench, repository, t3Project } from './support/live-bench';
import { LAPTOP } from './support/memory-agent-directory';
import type { ResponseView } from './support/response-view';

const FIELDS = ['project', 'machine', 'agent', 'action'];

const CHOSEN_AT = '2026-12-29T11:00:00.000Z';

describe('private picker', () => {
  let bench: LiveBench;
  let harness: BridgeHarness;

  beforeEach(async () => {
    bench = await LiveBench.start();
    harness = bench.harness;
  });

  const open = (text = 'prosím pozri'): Promise<ResponseView> =>
    harness.send(checkCommand(discordMessage('61', text)));

  const select = (view: ResponseView, field: string, label: string): Promise<ResponseView> =>
    harness.send(click(view.customId(field), [view.value(field, label)]));

  const selected = (view: ResponseView): (string | undefined)[] =>
    FIELDS.map((field) => view.selected(field));

  it('opens as one private message and waits for the project', async () => {
    bench.mac.status = 'unreachable';

    const view = await open();

    expect(view.body).toMatchObject({
      type: 4,
      data: { flags: 32832, allowed_mentions: { parse: [] } },
    });
    expect(selected(view)).toEqual([undefined, 'Linux', 'Claude', 'Iba skontrolovať']);
    expect(view.text).toMatch(/Projekt[^]*Kde[^]*Agent[^]*Čo spraviť/);
    expect(view.options('machine').map(({ label }) => label)).toEqual(['Linux', 'Mac (offline)']);
    expect(view.options('action').map(({ label }) => label)).toEqual([
      'Iba skontrolovať',
      'Navrhnúť opravu',
      'Opraviť vo vlastnej vetve',
    ]);
    expect(view.text).not.toContain('Skontroluj');
    expect(view.button('Spustiť').disabled).toBe(true);
    expect(view.button('Spustiť a zapamätať pre tento kanál').disabled).toBe(true);

    const refused = await harness.send(click(view.customId('start')));
    expect(refused.has('project')).toBe(true);
    expect(bench.launches).toEqual([]);

    const chosen = await select(refused, 'project', 'Projekt alpha');
    expect(chosen.button('Spustiť').disabled).toBe(false);
    expect(chosen.button('Spustiť a zapamätať pre tento kanál').disabled).toBe(false);
  });

  it('prefers the choice of the channel, then the last used one', async () => {
    await harness.preferences.saveLastUsed(
      launchChoice({ projectId: 'beta', action: 'fix' }),
      CHOSEN_AT,
    );
    expect(selected(await open())).toEqual([
      'Projekt beta',
      'Linux',
      'Codex',
      'Opraviť vo vlastnej vetve',
    ]);

    await harness.preferences.remember('discord', CHANNEL_ID, launchChoice(), CHOSEN_AT);
    expect(selected(await open())).toEqual(['Projekt alpha', 'Linux', 'Codex', 'Navrhnúť opravu']);
  });

  it('uses the choice of the parent channel inside a thread', async () => {
    await harness.preferences.remember('discord', CHANNEL_ID, launchChoice(), CHOSEN_AT);
    const thread = { id: '400000000000000055', type: 11, name: 'v', parent_id: CHANNEL_ID };

    const view = await harness.send(checkCommand(discordMessage('62', 'x'), { channel: thread }));

    expect(view.selected('project')).toBe('Projekt alpha');
  });

  it('says which remembered values are gone and never offers a denied action', async () => {
    await bench.signIn('approval-required');
    await harness.preferences.remember(
      'discord',
      CHANNEL_ID,
      launchChoice({ projectId: 'zmazany', action: 'fix' }),
      CHOSEN_AT,
    );

    const view = await open();

    expect(selected(view)).toEqual([undefined, 'Linux', 'Codex', 'Iba skontrolovať']);
    expect(view.button('Spustiť').disabled).toBe(true);
    expect(view.options('action')).toHaveLength(2);
    expect(view.text).toContain('Skontroluj: projekt, čo spraviť.');
  });

  it('keeps every change selected in the next update', async () => {
    const opened = await open();
    const changedProject = await select(opened, 'project', 'Projekt alpha');
    const changedAgent = await select(changedProject, 'agent', 'Codex');
    const view = await select(changedAgent, 'action', 'Navrhnúť opravu');

    expect(view.body.type).toBe(7);
    expect(selected(view)).toEqual(['Projekt alpha', 'Linux', 'Codex', 'Navrhnúť opravu']);
  });

  it('pages a long project list and keeps the hidden choice visible', async () => {
    bench.t3.state.local.projects = Array.from({ length: 60 }, (_, index) =>
      t3Project(String(index)),
    );
    const first = await select(await open(), 'project', 'Projekt 0');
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
    bench.t3.state.local.projects = [
      t3Project('p'.repeat(300), { title: 'ž'.repeat(300), ...repository('r'.repeat(300)) }),
      t3Project('prázdny', { title: ' ' }),
    ];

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

  it('expires after 14 minutes', async () => {
    const opened = await open();
    harness.clock.advance(DRAFT_TTL_MS - 1);
    expect((await select(opened, 'agent', 'Codex')).has('start')).toBe(true);

    harness.clock.advance(1);
    const expired = await harness.send(click(opened.customId('start')));

    expect(expired.text).toBe('Tento výber už vypršal. Spusti príkaz na správe znova.');
    expect(bench.launches).toEqual([]);
  });

  it('ignores a value that is not on the list', async () => {
    const opened = await open();

    const view = await harness.send(click(opened.customId('project'), ['vymyslené']));
    const machine = await harness.send(click(opened.customId('machine'), [LAPTOP]));

    expect(selected(view)).toEqual(selected(opened));
    expect(selected(machine)).toEqual(selected(opened));
  });
});
