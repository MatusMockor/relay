import { OverrideRedundancy } from '@relay/engine';
import { describe, expect, it } from 'vitest';
import { present, stored } from './support/fixtures';
import { expander, parsedEvents, seriesFrom, vcalendar, windowOf } from './support/series-ics';

const UID = 'consent-machine@icloud.test';
const ZONE = 'Europe/Bratislava';
const redundancy = new OverrideRedundancy(expander);

const common = (partstat: string): string[] => [
  `UID:${UID}`,
  'SEQUENCE:6',
  'DTSTAMP:20261201T080000Z',
  'SUMMARY:Consent machine status',
  'DTEND;TZID=Europe/Bratislava:20261109T123000',
  'ORGANIZER;CN=Peter Kral:mailto:peter@partner.test',
  `ATTENDEE;CN=Jana;PARTSTAT=${partstat}:mailto:jana@partner.test`,
  'ATTENDEE;CN=Alice;PARTSTAT=NEEDS-ACTION:mailto:Alice@Relay.test',
];

const APPLE_UPDATE = vcalendar(
  'REQUEST',
  [],
  [
    ...common('ACCEPTED'),
    'DTSTART;TZID=Europe/Bratislava:20261109T120000',
    'RRULE:FREQ=WEEKLY;UNTIL=20270104T225959Z',
  ],
  [
    ...common('NEEDS-ACTION').map((line) =>
      line.startsWith('DTEND') ? 'DTEND;TZID=Europe/Bratislava:20261207T123000' : line,
    ),
    'RECURRENCE-ID;TZID=Europe/Bratislava:20261207T120000',
    'DTSTART;TZID=Europe/Bratislava:20261207T120000',
  ],
);

const FLOATING_UPDATE = vcalendar(
  'REQUEST',
  [],
  [
    ...common('ACCEPTED').filter((line) => !line.startsWith('DTEND')),
    'DTSTART:20261109T090000Z',
    'DTEND:20261109T093000Z',
    'RRULE:FREQ=WEEKLY;UNTIL=20270104T225959Z',
  ],
  [
    ...common('ACCEPTED').filter((line) => !line.startsWith('DTEND')),
    'RECURRENCE-ID:20261207T090000Z',
    'DTSTART:20261207T090000',
    'DTEND:20261207T093000',
  ],
);

const shifted = (lines: string[], sequence: string): string[] =>
  lines.map((line) => (line.startsWith('SEQUENCE') ? `SEQUENCE:${sequence}` : line));

const MOVED_FROM_NOVEMBER = vcalendar(
  'REQUEST',
  [],
  [
    ...shifted(common('ACCEPTED'), '7').filter((line) => !line.startsWith('DTEND')),
    'RECURRENCE-ID;RANGE=THISANDFUTURE;TZID=Europe/Bratislava:20261130T120000',
    'DTSTART;TZID=Europe/Bratislava:20261130T140000',
    'DTEND;TZID=Europe/Bratislava:20261130T143000',
  ],
);

const BACK_AT_NOON = vcalendar(
  'REQUEST',
  [],
  [
    ...shifted(common('ACCEPTED'), '8').filter((line) => !line.startsWith('DTEND')),
    'RECURRENCE-ID;TZID=Europe/Bratislava:20261207T120000',
    'DTSTART;TZID=Europe/Bratislava:20261207T120000',
    'DTEND;TZID=Europe/Bratislava:20261207T123000',
  ],
);

const MOVED_THREE_DAYS = vcalendar(
  'REQUEST',
  [],
  [
    ...shifted(common('ACCEPTED'), '7').filter((line) => !line.startsWith('DTEND')),
    'RECURRENCE-ID;RANGE=THISANDFUTURE;TZID=Europe/Bratislava:20261130T120000',
    'DTSTART;TZID=Europe/Bratislava:20261203T120000',
    'DTEND;TZID=Europe/Bratislava:20261203T123000',
  ],
);

const AT_SHIFTED_SLOT = vcalendar(
  'REQUEST',
  [],
  [
    ...shifted(common('ACCEPTED'), '8').filter((line) => !line.startsWith('DTEND')),
    'RECURRENCE-ID;TZID=Europe/Bratislava:20261207T120000',
    'DTSTART;TZID=Europe/Bratislava:20261210T120000',
    'DTEND;TZID=Europe/Bratislava:20261210T123000',
  ],
);

describe('same-slot overrides through the real parser and expander', () => {
  it('parses an override that is redundant next to its master', () => {
    const series = parsedEvents(APPLE_UPDATE).map(stored);
    const [master, override] = series;

    expect(override).toMatchObject({
      recurrenceId: '2026-12-07T11:00:00.000Z',
      startsAt: '2026-12-07T11:00:00.000Z',
      endsAt: '2026-12-07T11:30:00.000Z',
    });
    expect(redundancy.isRedundant(present(override), present(master), series, ZONE)).toBe(true);
  });

  it('expands the slot once at its unchanged time', () => {
    const occurrences = expander.expand(
      seriesFrom(UID, APPLE_UPDATE),
      windowOf('2026-12-07T00:00:00Z', '2026-12-08T00:00:00Z'),
    );

    expect(occurrences.map(({ start, end }) => [start, end])).toEqual([
      ['2026-12-07T11:00:00.000Z', '2026-12-07T11:30:00.000Z'],
    ]);
  });

  it('reports a floating override at a UTC slot as moved in the viewer zone', () => {
    const series = parsedEvents(FLOATING_UPDATE).map(stored);
    const [master, override] = series;

    expect(override?.startsAt).toBe(override?.recurrenceId);
    expect(redundancy.isRedundant(present(override), present(master), series, ZONE)).toBe(false);
  });

  it('keeps an override that undoes a this-and-future move as its own card', () => {
    const [master] = parsedEvents(APPLE_UPDATE).map(stored);
    const [range, override] = parsedEvents(MOVED_FROM_NOVEMBER, BACK_AT_NOON).map(stored);
    const series = [present(master), present(range), present(override)];

    expect(override?.startsAt).toBe('2026-12-07T11:00:00.000Z');
    expect(redundancy.isRedundant(present(override), present(master), series, ZONE)).toBe(false);
  });

  it('folds an override that sits in a slot shifted days away by a this-and-future move', () => {
    const [master] = parsedEvents(APPLE_UPDATE).map(stored);
    const [range, override] = parsedEvents(MOVED_THREE_DAYS, AT_SHIFTED_SLOT).map(stored);
    const series = [present(master), present(range), present(override)];

    expect(redundancy.isRedundant(present(override), present(master), series, ZONE)).toBe(true);
  });
});
