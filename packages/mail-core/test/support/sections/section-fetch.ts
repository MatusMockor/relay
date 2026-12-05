import { envelope, type SizeAdjustments, structure } from './body-structure';
import { entityAt, type MimeEntity } from './mime-tree';

export type SectionFault = 'nil' | 'omit' | 'short';

export interface StubMessage {
  readonly uid: number;
  readonly source: Buffer;
  readonly root: MimeEntity;
}

export interface FetchFaults {
  readonly sections: ReadonlyMap<string, SectionFault>;
  readonly sizes: SizeAdjustments;
}

const SECTION = /BODY\.PEEK\[([^\]]*)\](?:<(\d+)\.(\d+)>)?/gi;
const NUMBERED = /^(\d+(?:\.\d+)*)(?:\.(MIME|HEADER|TEXT))?$/;

const suffixed = (entity: MimeEntity, suffix: string | undefined): Buffer | null => {
  if (suffix === 'MIME') {
    return entity.header;
  }
  if (suffix === 'HEADER') {
    return entity.message?.header ?? null;
  }
  if (suffix === 'TEXT') {
    return entity.message?.body ?? null;
  }
  return entity.body;
};

export const sectionBytes = (message: StubMessage, section: string): Buffer | null => {
  const upper = section.toUpperCase();
  if (upper === '') {
    return message.source;
  }
  if (upper === 'HEADER') {
    return message.root.header;
  }
  if (upper === 'TEXT') {
    return message.root.body;
  }
  const match = NUMBERED.exec(upper);
  const entity = match?.[1] === undefined ? null : entityAt(message.root, match[1]);
  return entity === null ? null : suffixed(entity, match?.[2]);
};

const literal = (name: string, value: Buffer): Buffer =>
  Buffer.concat([Buffer.from(` ${name} {${String(value.length)}}\r\n`, 'latin1'), value]);

const sectionItem = (
  message: StubMessage,
  faults: FetchFaults,
  [, section = '', start, length]: RegExpMatchArray,
): Buffer => {
  const upper = section.toUpperCase();
  const fault = faults.sections.get(upper);
  const name = start === undefined ? `BODY[${upper}]` : `BODY[${upper}]<${start}>`;
  const bytes = sectionBytes(message, section);
  if (fault === 'omit') {
    return Buffer.alloc(0);
  }
  if (fault === 'nil' || bytes === null) {
    return Buffer.from(` ${name} NIL`, 'latin1');
  }
  const from = Number(start ?? 0);
  const sliced = bytes.subarray(from, length === undefined ? undefined : from + Number(length));
  return literal(name, fault === 'short' ? sliced.subarray(0, -1) : sliced);
};

const plainItems = (message: StubMessage, faults: FetchFaults, upper: string): string[] => [
  `UID ${String(message.uid)}`,
  ...(upper.includes('RFC822.SIZE') ? [`RFC822.SIZE ${String(message.source.length)}`] : []),
  ...(upper.includes('BODYSTRUCTURE')
    ? [`BODYSTRUCTURE ${structure(message.root, '', faults.sizes)}`]
    : []),
  ...(upper.includes('ENVELOPE') ? [`ENVELOPE ${envelope(message.root)}`] : []),
];

export const fetchLine = (
  sequence: number,
  message: StubMessage,
  faults: FetchFaults,
  command: string,
): Buffer => {
  const items = plainItems(message, faults, command.toUpperCase()).join(' ');
  const sections = [...command.matchAll(SECTION)].map((match) =>
    sectionItem(message, faults, match),
  );
  return Buffer.concat([
    Buffer.from(`* ${String(sequence)} FETCH (${items}`, 'latin1'),
    ...sections,
    Buffer.from(')\r\n', 'latin1'),
  ]);
};

export const requestedSections = (command: string): string[] =>
  [...command.matchAll(SECTION)].map((match) => (match[1] ?? '').toUpperCase());
