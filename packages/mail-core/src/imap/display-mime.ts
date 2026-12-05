import type { StructureNode } from './body-text-responses';

export interface DisplayContent {
  readonly header: Buffer;
  readonly leaves: ReadonlyMap<StructureNode, Buffer>;
  readonly messageHeaders: ReadonlyMap<StructureNode, Buffer>;
  readonly leafHeaders: ReadonlyMap<StructureNode, Buffer>;
}

const CRLF = '\r\n';
const CONTENT_FIELDS = new Set([
  'content-type',
  'content-transfer-encoding',
  'content-disposition',
  'mime-version',
]);
const LEAF_PARAMETERS = ['charset', 'format', 'delsp'];

const fieldsOf = (header: Buffer): string[] =>
  header
    .toString('latin1')
    .split(/\r?\n/)
    .reduce<string[]>((fields, line) => {
      if (line === '') {
        return fields;
      }
      if (/^[ \t]/.test(line) && fields.length > 0) {
        return [...fields.slice(0, -1), `${fields.at(-1) ?? ''}${CRLF}${line}`];
      }
      return [...fields, line];
    }, []);

export const hasContentType = (header: Buffer): boolean =>
  fieldsOf(header).some((field) => /^content-type\s*:/i.test(field));

const withoutContentFields = (header: Buffer): string[] =>
  fieldsOf(header).filter(
    (field) => !CONTENT_FIELDS.has(field.slice(0, field.indexOf(':')).trim().toLowerCase()),
  );

const quoted = (value: string): string => `"${value.replace(/(["\\])/g, '\\$1')}"`;

const leafFields = (node: StructureNode): string[] => {
  const parameters = LEAF_PARAMETERS.flatMap((name) => {
    const value = node.parameters?.[name];
    return value === undefined ? [] : [`; ${name}=${quoted(value)}`];
  });
  const disposition = node.disposition === undefined ? [] : [`Content-Disposition: inline`];
  return [
    `Content-Type: ${node.type}${parameters.join('')}`,
    `Content-Transfer-Encoding: ${node.encoding ?? '7bit'}`,
    ...disposition,
  ];
};

class DisplayMimeBuilder {
  constructor(
    private readonly content: DisplayContent,
    private readonly payload: string,
  ) {}

  build(node: StructureNode, prefix: readonly string[]): string {
    if (node.type.toLowerCase().startsWith('multipart/')) {
      return this.multipart(node, prefix);
    }
    const header = this.content.messageHeaders.get(node);
    if (header !== undefined) {
      const inner = node.childNodes?.[0];
      const fields = [...prefix, 'Content-Type: message/rfc822', 'Content-Disposition: inline'];
      const body = inner === undefined ? '' : this.build(inner, withoutContentFields(header));
      return `${fields.join(CRLF)}${CRLF}${CRLF}${body}`;
    }
    const body = this.content.leaves.get(node)?.toString('latin1') ?? '';
    const own = this.content.leafHeaders.get(node);
    const fields = own === undefined ? leafFields(node) : fieldsOf(own);
    return `${[...prefix, ...fields].join(CRLF)}${CRLF}${CRLF}${body}`;
  }

  includes(node: StructureNode): boolean {
    if (this.content.leaves.has(node)) {
      return true;
    }
    return (node.childNodes ?? []).some((child) => this.includes(child));
  }

  private multipart(node: StructureNode, prefix: readonly string[]): string {
    const boundary = this.boundary();
    const children = (node.childNodes ?? []).filter((child) => this.includes(child));
    const fields = [...prefix, `Content-Type: ${node.type}; boundary=${quoted(boundary)}`];
    const parts = children.map((child) => `--${boundary}${CRLF}${this.build(child, [])}${CRLF}`);
    return `${fields.join(CRLF)}${CRLF}${CRLF}${parts.join('')}--${boundary}--${CRLF}`;
  }

  private boundary(): string {
    const random = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const candidate = `relay-${Buffer.from(random).toString('hex')}`;
    return this.payload.includes(candidate) ? this.boundary() : candidate;
  }
}

export const displayMime = (structure: StructureNode, content: DisplayContent): Buffer => {
  const payload = [
    ...content.leaves.values(),
    ...content.messageHeaders.values(),
    ...content.leafHeaders.values(),
  ]
    .map((buffer) => buffer.toString('latin1'))
    .join(CRLF);
  const builder = new DisplayMimeBuilder(content, payload);
  const root = [...withoutContentFields(content.header), 'MIME-Version: 1.0'];
  return Buffer.from(builder.build(structure, root), 'latin1');
};
