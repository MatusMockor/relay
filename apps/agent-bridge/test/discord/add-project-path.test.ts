import { describe, expect, it } from 'vitest';
import { click, submitModal } from './support/interactions';
import { ADD, CONFIRM, CREATE, ENTER_PATH, MODAL, ProjectBench } from './support/project-bench';

describe('adding a project by its path', () => {
  it('asks for the path on a linked machine and starts at the parent of its projects', async () => {
    const bench = await ProjectBench.start();
    const {
      harness,
      live: { mac },
      t3,
    } = bench;
    mac.folders = { '/work/shop': [] };
    const picker = await bench.onMac();

    const modal = await harness.press(picker, ADD);
    expect(modal.body.type).toBe(MODAL);
    expect(JSON.stringify(modal.body)).toContain('"value":"/work"');

    const proposed = await bench.submit(modal, ' /work/other/../shop/ ');
    expect(proposed.body.type).toBe(7);
    expect(proposed.text).toContain('Stroj: Mac');
    const added = await harness.press(proposed, CONFIRM);

    expect(added.selected('project')).toBe('shop');
    expect(added.selected('machine')).toBe('Mac');
    expect(mac.projects).toHaveLength(2);
    expect(t3.state.local.projects).toHaveLength(1);
  });

  it.each(['shop', '~/shop', '/', '/work/a\u0000b'])('refuses the path %j', async (value) => {
    const bench = await ProjectBench.start();
    const { harness, t3 } = bench;
    const modal = await harness.press(await bench.browseTo(), ENTER_PATH);

    const refused = await bench.submit(modal, value);

    expect(refused.text).toContain('Toto nie je platná cesta.');
    expect((await harness.press(refused, 'Späť')).has('project')).toBe(true);
    expect(t3.callsTo(CREATE)).toHaveLength(0);
  });

  it('keeps the picker usable when the owner closes the window', async () => {
    const bench = await ProjectBench.start();
    const { harness } = bench;
    const browsing = await bench.browseTo();
    await harness.press(browsing, ENTER_PATH);

    expect((await harness.press(browsing, 'Späť')).has('project')).toBe(true);
  });

  it('does not accept a path from another channel or a public message', async () => {
    const bench = await ProjectBench.start();
    const { harness, t3 } = bench;
    const modal = await harness.press(await bench.browseTo(), ENTER_PATH);
    const id = modal.body.data?.custom_id ?? '';
    const elsewhere = { channel: { id: '400000000000000099', type: 0 } };

    for (const overrides of [elsewhere, { message: { id: '1', flags: 0 } }]) {
      const refused = await harness.send(submitModal(id, '/work/shop', overrides));
      expect(refused.text).toContain('Tento výber sa dá ovládať iba v súkromnej správe');
    }
    expect(t3.callsTo(CREATE)).toHaveLength(0);
  });

  it.each([{ custom_id: 'other' }, { type: 3 }, { custom_id: undefined }, { type: undefined }])(
    'does not accept a submitted field with %j',
    async (input) => {
      const bench = await ProjectBench.start();
      const { harness } = bench;
      const modal = await harness.press(await bench.browseTo(), ENTER_PATH);
      const id = modal.body.data?.custom_id ?? '';

      const refused = await harness.send(submitModal(id, bench.path('dev', 'shop'), {}, input));

      expect(refused.text).toContain('Tejto požiadavke z Discordu nerozumiem.');
    },
  );

  it('does not let a submitted window press another control', async () => {
    const bench = await ProjectBench.start();
    const picker = await bench.open();

    const refused = await bench.harness.send(submitModal(picker.customId('cancel'), 'x'));

    expect(refused.text).toContain('Tejto požiadavke z Discordu nerozumiem.');
  });

  it('does not accept a path from anything but the window', async () => {
    const bench = await ProjectBench.start();
    const { harness } = bench;
    const modal = await harness.press(await bench.browseTo(), ENTER_PATH);
    const id = modal.body.data?.custom_id ?? '';

    const refused = await harness.send(click(id, [bench.path('dev', 'shop')]));

    expect(refused.text).toContain('Tejto požiadavke z Discordu nerozumiem.');
  });

  it('does not accept a field that is not wrapped in a label', async () => {
    const bench = await ProjectBench.start();
    const { harness } = bench;
    const modal = await harness.press(await bench.browseTo(), ENTER_PATH);
    const id = modal.body.data?.custom_id ?? '';
    const component = { type: 4, id: 2, custom_id: 'path', value: bench.path('dev', 'shop') };
    const data = { custom_id: id, components: [{ type: 1, id: 1, component }] };

    const refused = await harness.send(submitModal(id, '', { data }));

    expect(refused.text).toContain('Tejto požiadavke z Discordu nerozumiem.');
  });

  it('says when the machine went offline and can try again', async () => {
    const bench = await ProjectBench.start();
    const {
      harness,
      live: { mac },
    } = bench;
    mac.folders = { '/work/shop': [] };
    const modal = await harness.press(await bench.onMac(), ADD);
    const proposed = await bench.submit(modal, '/work/shop');
    mac.status = 'unreachable';

    const refused = await harness.press(proposed, CONFIRM);
    expect(refused.text).toContain('Vybraný stroj je offline, projekt sa nepridal.');

    mac.status = 'reachable';
    const added = await harness.press(refused, 'Skúsiť znova');
    expect(added.selected('project')).toBe('shop');
  });
});
