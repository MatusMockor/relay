import type { CalendarEventId } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { seedAccount } from '../support/fixtures';
import { deliver, master } from '../support/range-invites';
import {
  cardIds,
  cardsOf,
  inPlaceOverride,
  masterRow,
  oneMessage,
  organizerPending,
  SHOUTED_ORGANIZER,
  SLOT,
  slotRow,
  ZONE,
} from '../support/series-cards';
import { createTestEngine, USER_ID } from '../support/test-engine';

describe('one invitation card per series in a thread', () => {
  it('shows only the master card when an identical override arrives in the same message', async () => {
    const engine = createTestEngine();
    const seeded = await seedAccount(engine);
    await deliver(engine, seeded, 'apple', oneMessage(master({ sequence: 6 }), inPlaceOverride()));
    const series = masterRow(engine);

    expect(slotRow(engine)?.threadId).toBe(series?.threadId);
    const cards = await cardsOf(engine, series);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      eventId: series?.id,
      recurring: true,
      start: '2026-11-16T09:00:00.000Z',
    });
  });

  it('folds an override that differs only in another attendee answer and email case', async () => {
    const engine = createTestEngine();
    const seeded = await seedAccount(engine);
    await deliver(
      engine,
      seeded,
      'apple',
      oneMessage(
        master({ sequence: 6 }),
        inPlaceOverride({ attendees: organizerPending, organizer: SHOUTED_ORGANIZER }),
      ),
    );

    expect(await cardIds(engine, masterRow(engine))).toEqual([masterRow(engine)?.id]);
  });

  it('shows the occurrence card again once only the series is answered', async () => {
    const engine = createTestEngine();
    const seeded = await seedAccount(engine);
    await deliver(engine, seeded, 'apple', oneMessage(master({ sequence: 6 }), inPlaceOverride()));
    const series = masterRow(engine);

    await engine.services.calendar.respond(
      USER_ID,
      series?.id as CalendarEventId,
      'accepted',
      ZONE,
    );

    expect(masterRow(engine)?.myPartstat).toBe('accepted');
    expect(await cardIds(engine, series)).toEqual([series?.id, slotRow(engine)?.id].sort());
  });

  it('keeps the card of an in-place override whose master is in another thread', async () => {
    const engine = createTestEngine();
    const seeded = await seedAccount(engine);
    await deliver(engine, seeded, 'series', master());
    await deliver(engine, seeded, 'slot', oneMessage(inPlaceOverride({ sequence: 0 })));
    const slot = slotRow(engine);

    expect(slot?.threadId).not.toBe(masterRow(engine)?.threadId);
    const cards = await cardsOf(engine, slot);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ eventId: slot?.id, recurring: false, start: SLOT });
    expect(await cardsOf(engine, masterRow(engine))).toHaveLength(1);
  });
});
