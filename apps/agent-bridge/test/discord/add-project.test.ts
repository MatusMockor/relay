import { rm, symlink } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { deferred } from './support/bridge-harness';
import { click } from './support/interactions';
import {
  ADD,
  CONFIRM,
  CREATE,
  ENTER_PATH,
  MODAL,
  ProjectBench,
  USE,
} from './support/project-bench';

describe('adding a project of this machine', () => {
  it('browses folders, asks for a confirmation and selects the new project', async () => {
    const bench = await ProjectBench.start();
    const { harness, t3 } = bench;
    const shop = bench.path('dev', 'shop');
    const api = bench.path('dev', 'shop', 'api');
    t3.state.local.folders = { [shop]: [{ path: api, name: 'api', discovered: true }] };
    const picker = await harness.choose(await bench.open(), 'action', 'Navrhnúť opravu');

    const browsing = await harness.press(picker, ADD);
    expect(browsing.options('add-open').map(({ label }) => label)).toEqual(['known', 'shop']);
    const opened = await harness.choose(browsing, 'add-open', 'shop');
    const proposed = await harness.press(opened, USE);
    expect(proposed.text).toContain('Názov: shop');
    expect(proposed.text).toContain('Žiadne vlákno sa tým nespustí.');
    expect(t3.callsTo(CREATE)).toHaveLength(0);

    const added = await harness.press(proposed, CONFIRM);

    expect(t3.callsTo(CREATE)).toEqual([{ workspaceRoot: shop, title: 'shop' }]);
    expect(added.text).toContain('Projekt je pridaný a vybraný.');
    expect(added.selected('project')).toBe('shop');
    expect(added.options('folder').map(({ label }) => label)).toEqual(['Celý projekt', 'api']);
    expect(added.selected('action')).toBe('Navrhnúť opravu');
    expect(t3.threads).toHaveLength(0);
    expect((await bench.open()).options('project')).toHaveLength(2);
  });

  it('goes up only to the home folder', async () => {
    const bench = await ProjectBench.start();
    const { harness } = bench;
    const browsing = await bench.browseTo('shop');
    expect(browsing.options('add-open').map(({ label }) => label)).toEqual(['api']);

    const dev = await harness.press(browsing, 'O úroveň vyššie');
    const home = await harness.press(dev, 'O úroveň vyššie');

    expect(home.options('add-open').map(({ label }) => label)).toEqual(['dev']);
    expect(home.button('O úroveň vyššie').disabled).toBe(true);
    expect(home.button(USE).disabled).toBe(true);
  });

  it('selects the project a folder already has without adding it', async () => {
    const bench = await ProjectBench.start();
    const { harness, t3 } = bench;

    const selected = await harness.press(await bench.browseTo('known'), USE);

    expect(selected.selected('project')).toBe('Známy');
    expect(selected.text).toContain('Tento priečinok už projekt má, vybral som ho.');
    expect(t3.callsTo(CREATE)).toHaveLength(0);
  });

  it('goes back with the other choices kept and can be cancelled', async () => {
    const bench = await ProjectBench.start();
    const { harness, t3 } = bench;
    const known = await harness.choose(await bench.open(), 'project', 'Známy');
    const picker = await harness.choose(known, 'action', 'Navrhnúť opravu');
    const proposed = await harness.press(
      await harness.choose(await harness.press(picker, ADD), 'add-open', 'shop'),
      USE,
    );

    const back = await harness.press(proposed, 'Späť');
    expect(back.selected('project')).toBe('Známy');
    expect(back.selected('action')).toBe('Navrhnúť opravu');
    expect(back.button('Spustiť').disabled).toBe(false);

    const browsing = await harness.press(back, ADD);
    const cancelled = await harness.press(browsing, 'Zrušiť');
    expect(cancelled.text).toBe('Výber bol zrušený.');
    expect((await harness.press(proposed, CONFIRM)).text).toBe('Výber bol zrušený.');
    expect(t3.callsTo(CREATE)).toHaveLength(0);
  });

  it('adds once for a double click', async () => {
    const bench = await ProjectBench.start();
    const { harness, t3 } = bench;
    t3.state.local.folders = { [bench.path('dev', 'shop')]: [] };
    const proposed = await harness.press(await bench.browseTo('shop'), USE);
    t3.failNext(CREATE, { type: 'delay', milliseconds: 200 });
    const confirm = proposed.button(CONFIRM).custom_id ?? '';
    const [first, second] = [click(confirm), click(confirm)];
    harness.discord.sendInteraction(first.payload);
    harness.discord.sendInteraction(second.payload);

    expect((await harness.response(second)).text).toBe('Pridávam projekt...');
    expect((await harness.response(first)).text).toContain('Projekt je pridaný a vybraný.');
    expect(t3.callsTo(CREATE)).toHaveLength(1);
  });

  it('says that a folder disappeared and lets the owner enter another path', async () => {
    const bench = await ProjectBench.start();
    const { harness } = bench;
    const proposed = await harness.press(await bench.browseTo('shop'), USE);

    const refused = await harness.press(proposed, CONFIRM);

    expect(refused.text).toContain('Taký priečinok na vybranom stroji nie je.');
    expect((await harness.press(refused, ENTER_PATH)).body.type).toBe(MODAL);
  });

  it('checks the list before it offers and makes another attempt', async () => {
    const bench = await ProjectBench.start();
    const { harness, t3 } = bench;
    const shop = bench.path('dev', 'shop');
    t3.state.local.folders = { [shop]: [] };
    const proposed = await harness.press(await bench.browseTo('shop'), USE);
    t3.failNext(CREATE, { type: 'drop-before-run' });
    const lists = t3.callsTo('t3_project_list').length;

    const unsure = await harness.press(proposed, CONFIRM);
    expect(unsure.text).toContain('projekt možno vznikol');
    expect(t3.callsTo('t3_project_list').length).toBeGreaterThan(lists + 1);

    const added = await harness.press(unsure, 'Overiť a skúsiť znova');
    expect(added.selected('project')).toBe('shop');
    expect(t3.callsTo(CREATE)).toHaveLength(2);
  });

  it('drops folders that load after the owner moved to another machine', async () => {
    const gate = deferred();
    const bench = await ProjectBench.start('full-access', (folders) => ({
      open: async (path) => {
        await gate.promise;
        return folders.open(path);
      },
    }));
    const { harness } = bench;
    const picker = await bench.open();
    const browse = click(picker.button(ADD).custom_id ?? '');
    harness.discord.sendInteraction(browse.payload);
    const mac = await harness.choose(picker, 'machine', 'Mac');
    expect(mac.selected('machine')).toBe('Mac');
    gate.resolve();

    const late = await harness.response(browse);

    expect(late.has('add-open')).toBe(false);
    expect(late.selected('machine')).toBe('Mac');
  });

  it.each([
    ['outside', 'outside the home folder'],
    ['home/.hidden/inner', 'in a hidden folder'],
    ['home/link', 'behind a link that leads out'],
    ['home/missing', 'that does not exist'],
    ['home', 'that is the home folder itself'],
  ])('refuses the typed path %s, a folder %s', async (path) => {
    const bench = await ProjectBench.start();
    const { harness, t3 } = bench;
    const typed = bench.path('..', path);
    t3.state.local.folders = { [typed]: [] };
    const modal = await harness.press(await bench.browseTo(), ENTER_PATH);

    const refused = await bench.submit(modal, typed);

    expect(refused.text).toContain('iba viditeľný priečinok v tvojom domovskom priečinku');
    expect(refused.has('add-confirm')).toBe(false);
    expect((await harness.press(refused, ENTER_PATH)).body.type).toBe(MODAL);
    expect(t3.callsTo(CREATE)).toHaveLength(0);
  });

  it('proposes the real folder behind a typed link', async () => {
    const bench = await ProjectBench.start();
    await symlink(bench.path('dev', 'shop'), bench.path('shortcut'));
    const modal = await bench.harness.press(await bench.browseTo(), ENTER_PATH);

    const proposed = await bench.submit(modal, bench.path('shortcut'));

    expect(proposed.text).toContain('Názov: shop');
  });

  it('checks the folder again right before it is added', async () => {
    const bench = await ProjectBench.start();
    const { harness, t3 } = bench;
    const shop = bench.path('dev', 'shop');
    t3.state.local.folders = { [shop]: [] };
    const proposed = await harness.press(await bench.browseTo('shop'), USE);
    await rm(shop, { recursive: true });
    await symlink(bench.path('..', 'outside'), shop);

    const refused = await harness.press(proposed, CONFIRM);

    expect(refused.text).toContain('iba viditeľný priečinok v tvojom domovskom priečinku');
    expect(t3.callsTo(CREATE)).toHaveLength(0);
  });

  it('never writes the path to the log', async () => {
    const bench = await ProjectBench.start();
    const { harness } = bench;
    await harness.press(await harness.press(await bench.browseTo('shop'), USE), CONFIRM);

    expect(harness.log).toContainEqual({ event: 'project-add-failed', reason: 'folder-missing' });
    expect(JSON.stringify(harness.log)).not.toContain('shop');
  });
});

describe('adding a project without full access', () => {
  it.each(['approval-required', 'auto-accept-edits'] as const)(
    'explains with %s access what is missing and sends nothing',
    async (access) => {
      const bench = await ProjectBench.start(access);
      const { harness, t3 } = bench;

      const refused = await harness.press(await bench.open(), ADD);

      expect(refused.text).toContain('treba do T3 Code plný prístup');
      expect(refused.has('add-confirm')).toBe(false);
      expect(refused.has('add-path')).toBe(false);
      expect((await harness.press(refused, 'Späť')).has('project')).toBe(true);
      expect(t3.callsTo(CREATE)).toHaveLength(0);
    },
  );
});
