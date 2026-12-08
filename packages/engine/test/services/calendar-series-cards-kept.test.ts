import { describe, expect, it } from 'vitest';
import { calendarOf } from '../support/calendar-fixtures';
import { deliverMail, seedAccount } from '../support/fixtures';
import {
  cancelFrom,
  CUT,
  deliver,
  instance,
  master,
  occurrenceRow,
  rangeRow,
} from '../support/range-invites';
import {
  cardIds,
  cardsOf,
  inPlaceOverride,
  masterRow,
  oneMessage,
  slotRow,
} from '../support/series-cards';
import { createTestEngine, USER_ID } from '../support/test-engine';

const DROPPED = '2026-11-30T09:00:00.000Z';

describe('override cards kept next to the master card', () => {
  it('keeps range records and cancelled overrides', async () => {
    const engine = createTestEngine();
    const seeded = await seedAccount(engine);
    await deliver(
      engine,
      seeded,
      'mixed',
      oneMessage(
        master({ sequence: 1 }),
        instance('11-23', {
          sequence: 1,
          thisAndFuture: true,
          startsAt: CUT,
          endsAt: '2026-11-23T10:00:00.000Z',
        }),
        instance('11-30', { sequence: 1, status: 'cancelled' }),
        inPlaceOverride(),
      ),
    );

    expect(await cardIds(engine, masterRow(engine))).toEqual(
      [masterRow(engine)?.id, rangeRow(engine, CUT)?.id, occurrenceRow(engine, DROPPED)?.id].sort(),
    );
  });

  it('keeps a newer live override next to a cancelled master', async () => {
    const engine = createTestEngine();
    const seeded = await seedAccount(engine);
    await deliver(
      engine,
      seeded,
      'cancelled-series',
      oneMessage(master({ sequence: 1, status: 'cancelled' }), inPlaceOverride()),
    );

    const cards = await cardsOf(engine, masterRow(engine));
    expect(cards.map((card) => [card.eventId, card.status, card.canRespond]).sort()).toEqual(
      [
        [masterRow(engine)?.id, 'cancelled', false],
        [slotRow(engine)?.id, 'confirmed', true],
      ].sort(),
    );
  });

  it('keeps an override the series cancelled while it is still stored as confirmed', async () => {
    const engine = createTestEngine();
    const seeded = await seedAccount(engine);
    await deliver(engine, seeded, 'apple', oneMessage(master(), inPlaceOverride({ sequence: 0 })));
    await deliver(engine, seeded, 'cut', cancelFrom(DROPPED));

    expect(slotRow(engine)?.status).toBe('confirmed');
    const cards = await cardsOf(engine, masterRow(engine));
    expect(cards.find((card) => card.eventId === slotRow(engine)?.id)).toMatchObject({
      status: 'cancelled',
      canRespond: false,
    });
    expect(cards.find((card) => card.eventId === masterRow(engine)?.id)?.status).toBe('confirmed');
  });

  it('keeps a REQUEST override answerable next to a PUBLISH master', async () => {
    const engine = createTestEngine();
    const seeded = await seedAccount(engine);
    await deliver(engine, seeded, 'published', calendarOf('PUBLISH', ...master().events));
    engine.calendar.parser.register('invited', inPlaceOverride({ sequence: 0 }));
    deliverMail(seeded.server, 'INBOX', {
      id: 'invited',
      inReplyTo: 'published',
      headers: { 'X-Test-Calendar': 'invited' },
    });
    await engine.services.sync.syncAccount(USER_ID, seeded.account.id);

    expect(slotRow(engine)?.threadId).toBe(masterRow(engine)?.threadId);
    const cards = await cardsOf(engine, masterRow(engine));
    expect(cards.map((card) => [card.eventId, card.canRespond]).sort()).toEqual(
      [
        [masterRow(engine)?.id, false],
        [slotRow(engine)?.id, true],
      ].sort(),
    );
  });

  it('keeps an override next to a standalone master with the same uid', async () => {
    const engine = createTestEngine();
    const seeded = await seedAccount(engine);
    await deliver(
      engine,
      seeded,
      'standalone',
      oneMessage(master({ sequence: 6, recurring: false }), inPlaceOverride()),
    );

    expect(await cardIds(engine, masterRow(engine))).toEqual(
      [masterRow(engine)?.id, slotRow(engine)?.id].sort(),
    );
  });
});
