import { messageIdOf, type MimeEntity } from './mime-tree';

export type SizeAdjustments = Readonly<Record<string, number>>;

const quote = (value: string): string => `"${value.replace(/(["\\])/g, '\\$1')}"`;

const paramList = (params: Readonly<Record<string, string>>): string => {
  const entries = Object.entries(params);
  if (entries.length === 0) {
    return 'NIL';
  }
  return `(${entries.map(([key, value]) => `${quote(key)} ${quote(value)}`).join(' ')})`;
};

const lineCount = (body: Buffer): number => body.toString('latin1').split('\r\n').length;

const envelopeOf = (entity: MimeEntity): string => {
  const messageId = messageIdOf(entity);
  const id = messageId === null ? 'NIL' : quote(messageId);
  return `(NIL NIL NIL NIL NIL NIL NIL NIL NIL ${id})`;
};

const childPart = (path: string, index: number): string =>
  path === '' ? String(index + 1) : `${path}.${String(index + 1)}`;

const dispositionOf = (entity: MimeEntity): string =>
  entity.disposition === null
    ? 'NIL'
    : `(${quote(entity.disposition)} ${paramList(entity.dispositionParams)})`;

const leaf = (entity: MimeEntity, path: string, sizes: SizeAdjustments): string => {
  const [major = 'text', minor = 'plain'] = entity.type.split('/');
  const size = entity.body.length + (sizes[path === '' ? '1' : path] ?? 0);
  const fields = [
    quote(major),
    quote(minor),
    paramList(entity.params),
    'NIL',
    'NIL',
    quote(entity.encoding),
    String(size),
  ];
  if (entity.message !== null) {
    fields.push(envelopeOf(entity.message), structure(entity.message, path, sizes));
  }
  if (major === 'text' || entity.message !== null) {
    fields.push(String(lineCount(entity.body)));
  }
  return `(${[...fields, 'NIL', dispositionOf(entity), 'NIL', 'NIL'].join(' ')})`;
};

export const structure = (entity: MimeEntity, path: string, sizes: SizeAdjustments): string => {
  if (!entity.type.startsWith('multipart/')) {
    return leaf(entity, path, sizes);
  }
  const children = entity.children.map((child, index) =>
    structure(child, childPart(path, index), sizes),
  );
  const minor = entity.type.split('/')[1] ?? 'mixed';
  return `(${children.join('')} ${quote(minor)} ${paramList(entity.params)} NIL NIL NIL)`;
};

export const envelope = envelopeOf;
