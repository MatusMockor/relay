import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DRAFT_TTL_MS } from '../../src/discord/draft/draft-store';
import { BridgeHarness } from './support/bridge-harness';
import { CHANNEL_ID, checkCommand, click, discordMessage } from './support/interactions';
import { launchChoice } from './support/launch-choice';
import { LAPTOP, LOCAL, project } from './support/memory-agent-directory';
import type { ResponseView } from './support/response-view';

const FIELDS = ['project', 'machine', 'agent', 'action'];

const CHOSEN_AT = '2026-12-29T11:00:00.000Z';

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

  it('opens as one private message and waits for the project', async () => {
    const view = await open();

    expect(view.body).toMatchObject({
      type: 4,
      data: { flags: 32832, allowed_mentions: { parse: [] } },
    });
    expect(selected(view)).toEqual([undefined, 'Linux', 'Claude Opus', 'Iba skontrolovať']);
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
    expect(harness.launcher.requests).toEqual([]);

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
      'Codex GPT',
      'Opraviť vo vlastnej vetve',
    ]);

    await harness.preferences.remember('discord', CHANNEL_ID, launchChoice(), CHOSEN_AT);
    expect(selected(await open())).toEqual([
      'Projekt alpha',
      'Linux',
      'Codex GPT',
      'Navrhnúť opravu',
    ]);
  });

  it('uses the choice of the parent channel inside a thread', async () => {
    await harness.preferences.remember('discord', CHANNEL_ID, launchChoice(), CHOSEN_AT);
    const thread = { id: '400000000000000055', type: 11, name: 'v', parent_id: CHANNEL_ID };

    const view = await harness.send(checkCommand(discordMessage('62', 'x'), { channel: thread }));

    expect(view.selected('project')).toBe('Projekt alpha');
  });

  it('says which remembered values are gone and never offers a denied action', async () => {
    harness.directory.actionList = ['check'];
    await harness.preferences.remember(
      'discord',
      CHANNEL_ID,
      launchChoice({ projectId: 'zmazany', action: 'fix' }),
      CHOSEN_AT,
    );

    const view = await open();

    expect(selected(view)).toEqual([undefined, 'Linux', 'Codex GPT', 'Iba skontrolovať']);
    expect(view.button('Spustiť').disabled).toBe(true);
    expect(view.options('action')).toHaveLength(1);
    expect(view.text).toContain('Skontroluj: projekt, čo spraviť.');
  });

  it('keeps every change selected in the next update', async () => {
    const opened = await open();
    const changedProject = await select(opened, 'project', 'Projekt alpha');
    const changedAgent = await select(changedProject, 'agent', 'Codex GPT');
    const view = await select(changedAgent, 'action', 'Navrhnúť opravu');

    expect(view.body.type).toBe(7);
    expect(selected(view)).toEqual(['Projekt alpha', 'Linux', 'Codex GPT', 'Navrhnúť opravu']);
  });

  it('pages a long project list and keeps the hidden choice visible', async () => {
    harness.directory.projectLists.set(
      LOCAL,
      Array.from({ length: 60 }, (_, index) => project(LOCAL, String(index))),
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
