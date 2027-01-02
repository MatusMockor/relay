import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { markKey, sourceIdentityOf } from '../../src/main/agent-work/source-mark';
import { AgentWorkModuleWorld, HERMES_SERVER } from './support/agent-work-module';
import { HERMES_REF, PAPERCLIP_REF } from './support/stub-agent-work';

const KEY = '33333333-3333-4333-8333-333333333333';
const silence = () => new Promise<never>(() => undefined);

describe('silent agent services', () => {
  let world: AgentWorkModuleWorld;

  beforeEach(async () => {
    world = await AgentWorkModuleWorld.start({ read: 20, file: 20, write: 20, targets: 20 });
  });

  afterEach(async () => {
    await world.close();
  });

  it('offers the targets of the answering source', async () => {
    world.hermes.onTargets = silence;

    expect(await world.work.handlers.targets.read()).toMatchObject({
      hermes: [],
      paperclip: [{ companyId: PAPERCLIP_REF.companyId }],
      problems: { hermes: { code: 'offline' } },
    });
  });

  it('gives up a read with an error and a write as uncertain', async () => {
    world.hermes.onEarlier = silence;
    world.hermes.onReply = silence;
    const { reads, writes } = world.work.handlers;

    await expect(reads.earlier(HERMES_REF, 'e')).rejects.toMatchObject({
      code: 'provider_error',
      message: 'Zdroj neodpovedal včas.',
    });
    expect(
      await writes.reply({
        ref: HERMES_REF,
        sourceKey: sourceIdentityOf(HERMES_SERVER),
        replyKey: markKey(sourceIdentityOf(HERMES_SERVER), 'open'),
        text: 'Ahoj',
        files: [],
        requestKey: KEY,
      }),
    ).toMatchObject({ status: 'uncertain' });
    expect(world.hermes.replies).toHaveLength(1);
  });
});
