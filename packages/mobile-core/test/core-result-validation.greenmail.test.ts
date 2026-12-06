import { routeNodeSocketsToShims } from '@relay/react-native-node/testing';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { startAttachmentFileFixture } from './support/attachment-file-fixture';

const OVERLONG_TYPE = `application/x-${'a'.repeat(300)}`;

describe('core-side validation of mobile results against GreenMail', () => {
  const cleanups: (() => Promise<void>)[] = [];
  let restoreSockets: () => void = () => undefined;

  beforeAll(() => {
    restoreSockets = routeNodeSocketsToShims();
  });

  afterAll(() => {
    restoreSockets();
  });

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it(
    'answers a written file that fails its result schema with a sanitized error',
    { timeout: 120_000 },
    async () => {
      const fixture = await startAttachmentFileFixture();
      cleanups.push(() => fixture.close());
      const attachment = await fixture.receive({
        subject: 'Neznámy typ',
        text: 'Príloha má priveľmi dlhý typ.',
        attachments: [{ filename: 'tajne.bin', content: 'tajné', contentType: OVERLONG_TYPE }],
      });

      const result = await fixture.open(attachment.id, 'open-overlong-type');

      expect(attachment.contentType).toBe(OVERLONG_TYPE);
      expect(result).toEqual({
        ok: false,
        error: { code: 'internal', message: 'Jadro aplikácie vrátilo neplatnú odpoveď.' },
      });
      expect(fixture.harness.logs).toContainEqual(
        expect.stringContaining('Malformed core payload on attachment.file: contentType'),
      );
      expect(fixture.harness.logs.join('\n')).not.toContain('tajné');
    },
  );
});
