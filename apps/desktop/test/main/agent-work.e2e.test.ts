import { AgentSourceError, AgentWorkError } from '@relay/agent-overview';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expectOk } from './support/agent-overview-world';
import { AgentWorkWorld } from './support/agent-work-world';
import { HERMES_REF, PAPERCLIP_REF, workDetail } from './support/stub-agent-work';

const HIDDEN = {
  ok: false,
  error: { code: 'forbidden', message: 'Tento zdroj je v Relay skrytý.' },
};
const KEY = '33333333-3333-4333-8333-333333333333';

describe('work with agents over IPC', () => {
  let world: AgentWorkWorld;

  beforeEach(async () => {
    world = await AgentWorkWorld.start();
  });

  afterEach(async () => {
    await world.close();
  });

  it('streams an open run and closes its connection when the renderer leaves', async () => {
    const { events, leave } = world.watch(HERMES_REF);
    await expect.poll(() => world.hermes.live.length).toBe(1);
    world.hermes.live[0]?.emit({ type: 'detail', detail: workDetail(HERMES_REF) });
    await expect.poll(() => events.length).toBe(1);

    leave();
    await expect.poll(() => world.hermes.live.length).toBe(0);
  });

  it('refuses every call to a hidden source and ends its open run', async () => {
    const { ends } = world.watch(PAPERCLIP_REF);
    await expect.poll(() => world.paperclip.live.length).toBe(1);
    await world.hide(['paperclip']);

    await expect.poll(() => ends).toEqual(['end']);
    expect(world.paperclip.live).toEqual([]);
    const { bridge } = world;
    const ref = PAPERCLIP_REF;
    const calls = await Promise.all([
      bridge.invoke('local.agentWork.earlier', { ref, before: 'e' }),
      bridge.invoke('local.agentWork.document', { ref, key: 'plan' }),
      bridge.invoke('local.agentWork.openFile', { ref, fileId: 'f' }),
      bridge.invoke('local.agentWork.resolveLink', { ref, path: '/A/issues/A-1' }),
      bridge.invoke('local.agentWork.reply', {
        ref,
        sourceKey: world.sourceKey('paperclip'),
        replyKey: 'open',
        text: 'a',
        files: [],
        requestKey: KEY,
      }),
      bridge.invoke('local.agentWork.stop', { ref, stopKey: 'run-1' }),
      bridge.invoke('local.agentWork.resumeAgent', {
        ref,
        sourceKey: world.sourceKey('paperclip'),
        agentId: 'a',
      }),
    ]);
    calls.forEach((call) => {
      expect(call).toMatchObject(HIDDEN);
    });
    expect(world.paperclip.replies).toEqual([]);
    expect(world.watch(ref).events).toEqual([]);
  });

  it('stops a pending read of a hidden source', async () => {
    let asked: AbortSignal | null = null;
    world.hermes.onEarlier = (signal) => {
      asked = signal;
      return new Promise(() => undefined);
    };
    const read = world.bridge.invoke('local.agentWork.earlier', { ref: HERMES_REF, before: 'e' });
    await expect.poll(() => asked).not.toBeNull();
    await world.hide(['hermes']);

    expect(await read).toMatchObject({ ok: false, error: { code: 'provider_error' } });
    expect(asked).toMatchObject({ aborted: true });
  });

  it('offers targets of the other source while one is offline', async () => {
    world.hermes.onTargets = () =>
      Promise.reject(new AgentSourceError('offline', 'Hermes je nedostupný.'));

    expect(expectOk(await world.bridge.invoke('local.agentWork.targets'))).toEqual({
      hermes: [],
      paperclip: [{ companyId: PAPERCLIP_REF.companyId, name: 'Ukážková firma', agents: [] }],
      problems: { hermes: { code: 'offline', message: 'Hermes je nedostupný.' } },
      sourceKeys: { paperclip: expect.any(String) as string },
    });
  });

  it('tells an expired sign-in from a source that is hidden or not connected', async () => {
    world.hermes.onTargets = () =>
      Promise.reject(new AgentSourceError('signInRequired', 'Prihlás sa do Hermes.'));
    await world.hide(['paperclip']);
    expect(expectOk(await world.bridge.invoke('local.agentWork.targets'))).toEqual({
      hermes: null,
      paperclip: null,
      problems: { hermes: { code: 'signInRequired', message: 'Prihlás sa do Hermes.' } },
      sourceKeys: {},
    });

    await world.disconnect('hermes');
    expect(expectOk(await world.bridge.invoke('local.agentWork.targets'))).toEqual({
      hermes: null,
      paperclip: null,
      problems: {},
      sourceKeys: {},
    });
  });

  it('opens a received file as a private copy', async () => {
    const opened = await world.bridge.invoke('local.agentWork.openFile', {
      ref: PAPERCLIP_REF,
      fileId: 'f-1',
    });

    expect(expectOk(opened)).toEqual({ ok: true });
    expect(world.viewer.opened).toHaveLength(1);
    expect(world.viewer.opened[0]?.path).toMatch(/open-[^/]+\/ponuka\.pdf$/);
    expect(world.viewer.opened[0]?.content).toEqual(Buffer.from([1, 2]));
  });

  it.each(['navod.command', 'stranka.html', '\u0000.pdf'])(
    'does not open the received file %j',
    async (name) => {
      world.paperclip.onFile = () =>
        Promise.resolve({ name, mimeType: 'application/pdf', bytes: new Uint8Array([1]) });

      expect(
        await world.bridge.invoke('local.agentWork.openFile', { ref: PAPERCLIP_REF, fileId: 'f' }),
      ).toMatchObject({ ok: false, error: { code: 'validation_failed' } });
      expect(world.viewer.opened).toEqual([]);
    },
  );

  it.each([
    ['a file of an unsafe type', 'navod.command', true],
    ['a file that cannot be protected', 'ponuka.pdf', false],
  ])('sends the owner to the source with %s', async (_what, name, canProtect) => {
    world.canProtectFiles = canProtect;
    world.paperclip.onFile = () =>
      Promise.resolve({ name, mimeType: 'application/pdf', bytes: new Uint8Array([1]) });
    const opened = await world.bridge.invoke('local.agentWork.openFile', {
      ref: PAPERCLIP_REF,
      fileId: 'f',
    });
    expect(opened).toMatchObject({
      error: { message: expect.stringContaining('Otvor ho priamo v službe') as string },
    });
    expect(JSON.stringify(opened)).not.toContain('Stiahni');
  });

  it('passes the reason of a failed read on', async () => {
    world.paperclip.onEarlier = () =>
      Promise.reject(new AgentWorkError('notFound', 'Úloha už neexistuje.'));

    expect(
      await world.bridge.invoke('local.agentWork.earlier', { ref: PAPERCLIP_REF, before: 'e' }),
    ).toEqual({ ok: false, error: { code: 'not_found', message: 'Úloha už neexistuje.' } });
  });
});
