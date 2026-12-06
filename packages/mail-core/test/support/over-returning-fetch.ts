import type { LeadRow } from './scripted-rows';

export type ScriptedStructure = 'plain' | 'calendar' | 'report' | 'subtypeless';

export interface FetchScript {
  readonly literalBytes: number;
  readonly messages: number;
  readonly ignorePartial: boolean;
  readonly declaredSize: number;
  readonly displaySize: number;
  readonly structure: ScriptedStructure;
  readonly sectionBytes: Readonly<Record<string, number>>;
  readonly omitSections: readonly string[];
  readonly omitBodyStructure?: boolean;
  readonly declaredSizes?: Readonly<Record<number, number>>;
  readonly structurePadding?: number;
  readonly internalDate?: string;
}

export type FetchPiece = string | { readonly literal: number };

const CHUNK_BYTES = 65_536;
const FILLER = Buffer.alloc(CHUNK_BYTES, 'x');
const CALENDAR_HEAD = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nMETHOD:REQUEST\r\nX-RELAY-PAD:';
const CALENDAR_TAIL = '\r\nBEGIN:VEVENT\r\nUID:scripted\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';

const padParameter = (padding: number): string =>
  padding === 0 ? '' : ` "X-RELAY-PAD" "${'p'.repeat(padding)}"`;

const SECTION = /(?:BODY|BINARY)\.PEEK\[([^\]]*)\](?:<(\d+)\.(\d+)>)?/gi;
const ENVELOPE =
  '("Thu, 01 Jan 2026 00:00:00 +0000" "Scripted" NIL NIL NIL NIL NIL NIL NIL "<scripted@relay.test>")';
const PLAIN_LEAF = (size: number, padding = 0) =>
  `("TEXT" "PLAIN" ("CHARSET" "utf-8"${padParameter(padding)}) NIL NIL "7BIT" ${size} 1 NIL NIL NIL NIL)`;
const CALENDAR_LEAF =
  '("TEXT" "CALENDAR" ("CHARSET" "utf-8" "METHOD" "REQUEST") NIL NIL "7BIT" 200 4 NIL NIL NIL NIL)';

const INTERNAL_DATE = '01-Jan-2026 00:00:00 +0000';
const BAD_DATE = 'not a date';

const STATUS_LEAF = '("MESSAGE" "DELIVERY-STATUS" NIL NIL NIL "7BIT" 100 NIL NIL NIL NIL)';

const structureOf = (script: FetchScript): string => {
  if (script.structure === 'plain') {
    return PLAIN_LEAF(script.displaySize, script.structurePadding);
  }
  if (script.structure === 'subtypeless') {
    return `(${PLAIN_LEAF(100)} "" ("BOUNDARY" "b") NIL NIL NIL)`;
  }
  if (script.structure === 'report') {
    return `(${PLAIN_LEAF(100)}${STATUS_LEAF}${STATUS_LEAF} "REPORT" ("BOUNDARY" "b") NIL NIL NIL)`;
  }
  return `(${PLAIN_LEAF(100)}${CALENDAR_LEAF} "MIXED" ("BOUNDARY" "b") NIL NIL NIL)`;
};

const boundOf = (value: string, messages: number): number =>
  value === '*' ? messages : Number(value);

export const uidsOf = (set: string, messages: number): number[] =>
  set.split(',').flatMap((part) => {
    const [first = '', last = first] = part.split(':');
    const low = Math.min(boundOf(first, messages), boundOf(last, messages));
    const high = Math.min(Math.max(boundOf(first, messages), boundOf(last, messages)), messages);
    return Array.from({ length: Math.max(high - low + 1, 0) }, (_, index) => low + index);
  });

const attributesOf = (uid: number, items: string, script: FetchScript): string[] => {
  const upper = items.toUpperCase();
  const size = script.declaredSizes?.[uid] ?? script.declaredSize;
  const attributes: [string, string][] = [
    ['RFC822.SIZE', `RFC822.SIZE ${size}`],
    ['BODYSTRUCTURE', `BODYSTRUCTURE ${structureOf(script)}`],
    ['ENVELOPE', `ENVELOPE ${ENVELOPE}`],
    ['FLAGS', 'FLAGS ()'],
    ['INTERNALDATE', `INTERNALDATE "${script.internalDate ?? INTERNAL_DATE}"`],
  ];
  return attributes
    .filter(([key]) => upper.includes(key))
    .filter(([key]) => key !== 'BODYSTRUCTURE' || script.omitBodyStructure !== true)
    .map(([, value]) => value);
};

const sectionPieces = (items: string, script: FetchScript): FetchPiece[] =>
  [...items.matchAll(SECTION)].flatMap((match) => {
    const [, section = '', start, length] = match;
    if (script.omitSections.includes(section.toUpperCase())) {
      return [];
    }
    const partial = start === undefined || length === undefined ? null : Number(length);
    const origin = partial === null ? '' : `<${String(start)}>`;
    const scripted = script.sectionBytes[section.toUpperCase()];
    const bytes =
      scripted ??
      (partial === null || script.ignorePartial
        ? script.literalBytes
        : Math.min(partial, script.literalBytes));
    return [` BODY[${section}]${origin} {${bytes}}\r\n`, { literal: bytes }];
  });

export const fetchResponse = (uid: number, items: string, script: FetchScript): FetchPiece[] => [
  `* ${uid} FETCH (${[`UID ${uid}`, ...attributesOf(uid, items, script)].join(' ')}`,
  ...sectionPieces(items, script),
  ')\r\n',
];

export const leadResponse = (
  uid: number,
  lead: LeadRow,
  items: string,
  script: FetchScript,
): FetchPiece[] => {
  if (lead === 'badDate') {
    return fetchResponse(uid, items, { ...script, internalDate: BAD_DATE });
  }
  const payload: Readonly<Record<Exclude<LeadRow, 'badDate'>, string>> = {
    flags: 'FLAGS (\\Seen)',
    size: `RFC822.SIZE ${script.declaredSizes?.[uid] ?? script.declaredSize}`,
    wrongSection: 'BODY[9] {0}\r\n',
  };
  return [`* ${uid} FETCH (UID ${uid} ${payload[lead]})\r\n`];
};

function* filler(bytes: number): Generator<Buffer> {
  for (let left = bytes; left > 0; left -= CHUNK_BYTES) {
    yield FILLER.subarray(0, Math.min(CHUNK_BYTES, left));
  }
}

export function* literalChunks(bytes: number, structure: ScriptedStructure): Generator<Buffer> {
  const framing = CALENDAR_HEAD.length + CALENDAR_TAIL.length;
  if (structure === 'plain' || bytes < framing) {
    yield* filler(bytes);
    return;
  }
  yield Buffer.from(CALENDAR_HEAD);
  yield* filler(bytes - framing);
  yield Buffer.from(CALENDAR_TAIL);
}
