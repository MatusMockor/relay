import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HttpsFileFetcher, type LaunchService } from '../src';
import {
  FakeFileHost,
  type FakeT3Server,
  launchRequest,
  onMac,
  PNG_IMAGE,
  requestWith,
  sourceAttachment,
  sourceMessage,
} from './support';
import { LAUNCH, LaunchBench } from './support/launch-bench';

let bench: LaunchBench;
let t3: FakeT3Server;
let service: LaunchService;

beforeEach(async () => {
  bench = await LaunchBench.start();
  t3 = bench.t3;
  service = bench.service();
});

afterEach(() => bench.stop());

describe('the images of a launch', () => {
  it('hands the images of the source to a thread on this machine', async () => {
    const files = await FakeFileHost.start();
    const attachment = sourceAttachment({ url: files.serve('/a.png', PNG_IMAGE) });
    const allowed = { allowedHosts: { slack: [files.host] }, agent: files.agent };
    const message = sourceMessage({ attachments: [attachment] });

    const outcome = await bench
      .service(new HttpsFileFetcher(allowed))
      .launch(launchRequest({ messages: [message] }));
    await files.stop();

    const [sent] = t3.threads[0]?.attachments ?? [];
    expect(outcome.status).toBe('started');
    expect(sent).toMatchObject({ type: 'image', name: 'snimka.png', sizeBytes: PNG_IMAGE.length });
    expect(t3.state.uploads.get(sent?.id ?? '')?.bytes).toEqual(PNG_IMAGE);
    expect(t3.threads[0]?.message).not.toContain('nemáš k dispozícii');
  });

  it('starts on a linked machine and says the images stayed behind', async () => {
    t3.linkMachine({ environmentId: 'env-mac' });
    const message = sourceMessage({ attachments: [sourceAttachment()] });

    const outcome = await service.launch({ ...requestWith(onMac), messages: [message] });

    expect(outcome).toMatchObject({ status: 'started', environmentId: 'env-mac' });
    expect(t3.callsTo(LAUNCH)[0]).toMatchObject({ environmentId: 'env-mac' });
    expect(t3.callsTo(LAUNCH)[0]).not.toHaveProperty('attachments');
    expect(t3.threads[0]?.message).toContain('na tento počítač sa obrázky nedajú priložiť');
  });

  it('ignores the images of messages too old to be quoted', async () => {
    t3.linkMachine({ environmentId: 'env-mac' });
    const recent = Array.from({ length: 40 }, (_, index) => sourceMessage({ id: String(index) }));
    const messages = [sourceMessage({ attachments: [sourceAttachment()] }), ...recent];

    await service.launch({ ...requestWith(onMac), messages });

    expect(t3.threads[0]?.message).toContain('Starších správ vynechaných pre dĺžku: 1');
    expect(t3.threads[0]?.message).not.toContain('nemáš k dispozícii');
  });
});
