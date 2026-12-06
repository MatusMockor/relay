import { randomBytes } from 'node:crypto';

export interface MimeLeaf {
  readonly headers: readonly string[];
  readonly body: string;
}

export interface MimeBranch {
  readonly subtype: string;
  readonly boundary: string;
  readonly children: readonly MimeNode[];
}

export type MimeNode = MimeLeaf | MimeBranch;

export const PARTS_MESSAGE_ID = '<attachment-parts@relay.test>';

const isBranch = (node: MimeNode): node is MimeBranch => 'children' in node;

const renderNode = (node: MimeNode): string[] => {
  if (!isBranch(node)) {
    return [...node.headers, '', node.body];
  }
  return [
    `Content-Type: multipart/${node.subtype}; boundary="${node.boundary}"`,
    '',
    ...node.children.flatMap((child) => [`--${node.boundary}`, ...renderNode(child)]),
    `--${node.boundary}--`,
  ];
};

export const mimeMessage = (to: string, root: MimeNode, messageId = PARTS_MESSAGE_ID) =>
  Buffer.from(
    [
      'From: Peter <peter@partner.test>',
      `To: ${to}`,
      'Subject: Prilohy',
      'Date: Sun, 15 Nov 2026 10:00:00 +0100',
      `Message-ID: ${messageId}`,
      'MIME-Version: 1.0',
      ...renderNode(root),
      '',
    ].join('\r\n'),
    'latin1',
  );

const wrap = (text: string, width: number): string =>
  (text.match(new RegExp(`.{1,${String(width)}}`, 'g')) ?? []).join('\r\n');

export const base64Lines = (bytes: Uint8Array, width = 76): string =>
  wrap(Buffer.from(bytes).toString('base64'), width);

const QP_SAFE = /[A-Za-z0-9]/;

export const quotedPrintable = (bytes: Uint8Array): string => {
  const lines: string[] = [];
  let line = '';
  for (const byte of bytes) {
    const char = String.fromCharCode(byte);
    const token = QP_SAFE.test(char)
      ? char
      : `=${byte.toString(16).toUpperCase().padStart(2, '0')}`;
    if (line.length + token.length > 72) {
      lines.push(`${line}=`);
      line = '';
    }
    line += token;
  }
  return [...lines, line].join('\r\n');
};

export const attachmentLeaf = (
  type: string,
  filename: string,
  encoding: string,
  body: string,
  extra: readonly string[] = [],
): MimeLeaf => ({
  headers: [
    `Content-Type: ${type}; name="${filename}"`,
    `Content-Disposition: attachment; filename="${filename}"`,
    `Content-Transfer-Encoding: ${encoding}`,
    ...extra,
  ],
  body,
});

export const textLeaf = (type: string, body: string): MimeLeaf => ({
  headers: [`Content-Type: ${type}; charset=utf-8`, 'Content-Transfer-Encoding: 7bit'],
  body,
});

export const randomContent = (bytes: number): Uint8Array => new Uint8Array(randomBytes(bytes));

export const WINDOWS_1250_CSV = new Uint8Array([
  ...Buffer.from('Meno;Mesto\r\n', 'latin1'),
  0x8a,
  ...Buffer.from('tefan;', 'latin1'),
  0x8e,
  ...Buffer.from('ilina\r\n', 'latin1'),
  0x8a,
  0xe1,
  0xe8,
  0x9e,
  ...Buffer.from(' = 100 %; \tkoniec \r\n', 'latin1'),
]);

export interface PartsFixture {
  readonly source: Buffer;
  readonly pdf: Uint8Array;
  readonly png: Uint8Array;
  readonly reports: readonly [Uint8Array, Uint8Array];
}

export const partsFixture = (to: string): PartsFixture => {
  const pdf = randomContent(300_000);
  const png = randomContent(2_000);
  const reports: [Uint8Array, Uint8Array] = [randomContent(40_000), randomContent(50_000)];
  const report = (bytes: Uint8Array) =>
    attachmentLeaf('application/pdf', 'report.pdf', 'base64', base64Lines(bytes));
  const root: MimeBranch = {
    subtype: 'mixed',
    boundary: 'outer',
    children: [
      textLeaf('text/plain', 'Telo spravy'),
      attachmentLeaf('application/pdf', 'scan.pdf', 'base64', base64Lines(pdf)),
      attachmentLeaf(
        'text/csv; charset=windows-1250',
        'tabulka.csv',
        'quoted-printable',
        quotedPrintable(WINDOWS_1250_CSV),
      ),
      {
        subtype: 'related',
        boundary: 'related',
        children: [
          textLeaf('text/html', '<p>Logo</p><img src="cid:logo@relay">'),
          {
            headers: [
              'Content-Type: image/png; name="logo.png"',
              'Content-ID: <logo@relay>',
              'Content-Disposition: inline; filename="logo.png"',
              'Content-Transfer-Encoding: base64',
            ],
            body: base64Lines(png),
          },
        ],
      },
      { subtype: 'mixed', boundary: 'nested', children: reports.map(report) },
    ],
  };
  return { source: mimeMessage(to, root), pdf, png, reports };
};

export const singleAttachment = (to: string, leaf: MimeLeaf): Buffer =>
  mimeMessage(
    to,
    { subtype: 'mixed', boundary: 'single', children: [textLeaf('text/plain', 'Telo'), leaf] },
    `<single-${String(Date.now())}@relay.test>`,
  );
