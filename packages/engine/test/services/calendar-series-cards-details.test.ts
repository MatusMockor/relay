import { describe, expect, it } from 'vitest';
import { eventData } from '../support/calendar-fixtures';
import { seedAccount } from '../support/fixtures';
import { deliver, master } from '../support/range-invites';
import { cardIds, inPlaceOverride, masterRow, oneMessage, slotRow } from '../support/series-cards';
import { createTestEngine } from '../support/test-engine';

const GUEST = {
  name: 'Jana',
  email: 'jana@partner.test',
  partstat: 'needs-action',
  role: null,
} as const;

describe('same-slot overrides that differ from the master card', () => {
  it.each([
    ['a different location', { location: 'Zasadačka Váh' }],
    ['a different title', { summary: 'Plánovanie Q1 - iba raz' }],
    ['a different description', { description: 'Agenda iba pre tento týždeň' }],
    ['a different organizer', { organizer: { name: 'Eva', email: 'eva@partner.test' } }],
    [
      'a renamed organizer',
      { organizer: { name: 'Eva Nová', email: eventData().organizer?.email ?? '' } },
    ],
    ['a tentative status', { status: 'tentative' }],
    ['an extra attendee', { attendees: [...eventData().attendees, GUEST] }],
    ['a moved start', { startsAt: '2026-12-07T09:30:00.000Z', endsAt: '2026-12-07T10:30:00.000Z' }],
    ['a longer duration', { endsAt: '2026-12-07T10:30:00.000Z' }],
    ['an all-day time', { allDay: true }],
  ] as const)('keeps the override card with %s', async (_label, change) => {
    const engine = createTestEngine();
    const seeded = await seedAccount(engine);
    await deliver(
      engine,
      seeded,
      'apple',
      oneMessage(master({ sequence: 6 }), inPlaceOverride(change)),
    );

    expect(await cardIds(engine, masterRow(engine))).toEqual(
      [masterRow(engine)?.id, slotRow(engine)?.id].sort(),
    );
  });
});
