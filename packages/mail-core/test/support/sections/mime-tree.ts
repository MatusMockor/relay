export interface MimeEntity {
  readonly header: Buffer;
  readonly body: Buffer;
  readonly type: string;
  readonly params: Readonly<Record<string, string>>;
  readonly encoding: string;
  readonly disposition: string | null;
  readonly dispositionParams: Readonly<Record<string, string>>;
  readonly children: readonly MimeEntity[];
  readonly message: MimeEntity | null;
}

const CRLF = '\r\n';

const splitHeader = (raw: Buffer): { header: Buffer; body: Buffer } => {
  const end = raw.indexOf('\r\n\r\n');
  if (end === -1) {
    return { header: raw, body: Buffer.alloc(0) };
  }
  return { header: raw.subarray(0, end + 4), body: raw.subarray(end + 4) };
};

const fieldValue = (header: Buffer, name: string): string | null => {
  const unfolded = header.toString('latin1').replace(/\r\n[ \t]+/g, ' ');
  const line = unfolded.split(CRLF).find((entry) => entry.toLowerCase().startsWith(`${name}:`));
  return line === undefined ? null : line.slice(name.length + 1).trim();
};

const paramsOf = (value: string): Record<string, string> =>
  Object.fromEntries(
    value
      .split(';')
      .slice(1)
      .map((entry) => entry.trim())
      .filter((entry) => entry.includes('='))
      .map((entry) => [entry.slice(0, entry.indexOf('=')), entry.slice(entry.indexOf('=') + 1)])
      .map(([key = '', raw = '']) => [key.trim().toLowerCase(), raw.trim().replace(/^"|"$/g, '')]),
  );

const splitParts = (body: Buffer, boundary: string): Buffer[] => {
  const segments = `${CRLF}${body.toString('latin1')}`.split(`${CRLF}--${boundary}`).slice(1);
  const parts: Buffer[] = [];
  for (const segment of segments) {
    if (segment.startsWith('--')) {
      return parts;
    }
    parts.push(Buffer.from(segment.slice(segment.indexOf(CRLF) + 2), 'latin1'));
  }
  return parts;
};

export const parseEntity = (raw: Buffer, fallbackType = 'text/plain'): MimeEntity => {
  const { header, body } = splitHeader(raw);
  const contentType = fieldValue(header, 'content-type') ?? fallbackType;
  const type = (contentType.split(';')[0] ?? fallbackType).trim().toLowerCase();
  const params = paramsOf(contentType);
  const disposition = fieldValue(header, 'content-disposition');
  const childType = type === 'multipart/digest' ? 'message/rfc822' : 'text/plain';
  const boundary = params.boundary;
  return {
    header,
    body,
    type,
    params,
    encoding: (fieldValue(header, 'content-transfer-encoding') ?? '7bit').toLowerCase(),
    disposition: disposition === null ? null : (disposition.split(';')[0] ?? '').trim(),
    dispositionParams: disposition === null ? {} : paramsOf(disposition),
    children:
      type.startsWith('multipart/') && boundary !== undefined
        ? splitParts(body, boundary).map((part) => parseEntity(part, childType))
        : [],
    message: type === 'message/rfc822' ? parseEntity(body) : null,
  };
};

export const messageIdOf = (entity: MimeEntity): string | null =>
  fieldValue(entity.header, 'message-id');

const childAt = (entity: MimeEntity, index: number): MimeEntity | null => {
  if (entity.type.startsWith('multipart/')) {
    return entity.children[index - 1] ?? null;
  }
  return index === 1 ? entity : null;
};

const step = (entity: MimeEntity, index: number): MimeEntity | null => {
  const inner = entity.message;
  if (inner !== null) {
    return childAt(inner, index);
  }
  return childAt(entity, index);
};

export const entityAt = (root: MimeEntity, part: string): MimeEntity | null => {
  const [first = 0, ...rest] = part.split('.').map(Number);
  let entity = childAt(root, first);
  for (const index of rest) {
    if (entity === null) {
      return null;
    }
    entity = step(entity, index);
  }
  return entity;
};
