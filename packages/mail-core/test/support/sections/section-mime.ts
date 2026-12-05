const CRLF = '\r\n';

export interface MimePart {
  readonly headers: readonly string[];
  readonly body: string;
}

export const HEADER = [
  'From: Peter <peter@partner.test>',
  'To: me@sections.test',
  'Subject: Sprava',
  'Date: Sun, 15 Nov 2026 10:00:00 +0100',
  'Message-ID: <sections@partner.test>',
  'MIME-Version: 1.0',
];

export const part = (headers: readonly string[], body: string): MimePart => ({ headers, body });

export const multipart = (subtype: string, boundary: string, parts: readonly MimePart[]) =>
  part(
    [`Content-Type: multipart/${subtype}; boundary="${boundary}"`],
    [
      'Preamble.',
      ...parts.map((entry) => `--${boundary}${CRLF}${render(entry)}`),
      `--${boundary}--`,
      '',
    ].join(CRLF),
  );

export const render = (entry: MimePart): string =>
  `${entry.headers.join(CRLF)}${CRLF}${CRLF}${entry.body}`;

export const message = (root: MimePart, header: readonly string[] = HEADER): Buffer =>
  Buffer.from(`${header.join(CRLF)}${CRLF}${render(root)}`, 'latin1');

export const text = (type: string, body: string, extra: readonly string[] = []) =>
  part([`Content-Type: ${type}; charset=utf-8`, ...extra], body);

export const attachment = (bytes: number, name = 'katalog.pdf') =>
  part(
    [
      `Content-Type: application/pdf; name="${name}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${name}"`,
    ],
    Buffer.alloc(bytes, 65).toString('base64').replace(/.{76}/g, `$&${CRLF}`),
  );

export const utf8 = (value: string): string => Buffer.from(value, 'utf8').toString('latin1');
