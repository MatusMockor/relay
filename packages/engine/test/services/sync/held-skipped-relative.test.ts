import { describe, expect, it } from 'vitest';
import type { MessageParser, ParsedMessage } from '../../../src';
import { deliverMail, present, seedAccount } from '../../support/fixtures';
import { SimpleMessageParser } from '../../support/mail/simple-message-parser';
import { isStored, limitedEngine, syncAccount } from '../../support/source-limit';
import type { TestEngine } from '../../support/test-engine';

const MALFORMED = 'MALFORMED-MIME-PART';

class MarkerRejectingParser implements MessageParser {
  rejecting = true;
  private readonly inner = new SimpleMessageParser();

  parse(source: Uint8Array): Promise<ParsedMessage> {
    if (this.rejecting && new TextDecoder().decode(source).includes(MALFORMED)) {
      return Promise.reject(new Error('Malformed MIME structure'));
    }
    return this.inner.parse(source);
  }
}

const trashWindow = (engine: TestEngine) => {
  const trash = present(
    [...engine.db.tables.mailboxes.values()].find((mailbox) => mailbox.path === 'Trash'),
  );
  return engine.db.tables.syncStates.get(trash.id)?.initialWindow;
};

const seedThread = async (parser: MessageParser) => {
  const engine = limitedEngine({ initialWindowDays: 30 }, { messageParser: parser });
  const { account, server } = await seedAccount(engine);
  deliverMail(server, 'Archive', {
    id: 'r1',
    subject: 'Vlákno r1',
    date: '2026-09-01T08:00:00.000Z',
    body: MALFORMED,
  });
  deliverMail(server, 'Trash', {
    id: 'held',
    subject: 'Re: Vlákno',
    date: '2026-11-14T08:00:00.000Z',
    references: ['r1'],
  });
  return { engine, account };
};

describe('initial sync of a held mailbox whose relative cannot be parsed', () => {
  it('keeps the held mailbox incomplete while the relative is skipped', async () => {
    const parser = new MarkerRejectingParser();
    const { engine, account } = await seedThread(parser);

    await syncAccount(engine, account);

    expect(isStored(engine, 'Vlákno r1')).toBe(false);
    expect(isStored(engine, 'Re: Vlákno')).toBe(false);
    expect(trashWindow(engine)).not.toBeNull();

    parser.rejecting = false;
    await syncAccount(engine, account);

    expect(isStored(engine, 'Vlákno r1')).toBe(true);
    expect(isStored(engine, 'Re: Vlákno')).toBe(true);
    expect(trashWindow(engine)).toBeNull();
  });
});
