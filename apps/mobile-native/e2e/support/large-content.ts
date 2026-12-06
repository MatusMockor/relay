export const MIN_CONTENT_BYTES = 4_096;

const FILL_CHUNK_BYTES = 57 * 1024;
const BASE64_LINE_BYTES = 57;
const BASE64_LINE = /.{76}/g;

const PAGE_CONTENT = 'BT /F1 32 Tf 72 720 Td (Relay E2E velka zmluva) Tj ET';
const PDF_HEADER = '%PDF-1.4\n';
const PDF_OBJECTS = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
  `<< /Length ${String(PAGE_CONTENT.length)} >>\nstream\n${PAGE_CONTENT}\nendstream`,
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
] as const;
const PDF_FILLER = 'Relay E2E vypln\n';
const FILLER_TAIL = '\nendstream\nendobj\n';

const HTML_HEAD = '<!doctype html><html amp4email><head><meta charset="utf-8"></head><body>\n';
const HTML_FILLER = '<p>Relay E2E</p>\n';
const HTML_TAIL = '</body></html>\n';

function* filler(length: number, pattern: string): Generator<Buffer> {
  const block = Buffer.alloc(Math.min(FILL_CHUNK_BYTES, length), pattern, 'latin1');
  for (let left = length; left > 0; left -= block.length) {
    yield left >= block.length ? block : block.subarray(0, left);
  }
}

interface PdfLayout {
  readonly objects: string;
  readonly offsets: readonly number[];
}

const pdfLayout = (): PdfLayout => {
  const offsets: number[] = [];
  let objects = PDF_HEADER;
  PDF_OBJECTS.forEach((body, index) => {
    offsets.push(objects.length);
    objects += `${String(index + 1)} 0 obj\n${body}\nendobj\n`;
  });
  return { objects, offsets: [...offsets, objects.length] };
};

const fillerHead = (fill: number): string => `6 0 obj\n<< /Length ${String(fill)} >>\nstream\n`;

const xrefAtFor = (layout: PdfLayout, fill: number): number =>
  layout.objects.length + fillerHead(fill).length + fill + FILLER_TAIL.length;

const trailerOf = (offsets: readonly number[], xrefAt: number): string => {
  const entries = offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`);
  const size = String(offsets.length + 1);
  return [
    `xref\n0 ${size}\n0000000000 65535 f \n${entries.join('')}`,
    `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${String(xrefAt)}\n%%EOF\n`,
  ].join('');
};

const pdfLength = (layout: PdfLayout, fill: number): number => {
  const xrefAt = xrefAtFor(layout, fill);
  return xrefAt + trailerOf(layout.offsets, xrefAt).length;
};

const fillFor = (layout: PdfLayout, bytes: number): number => {
  let fill = Math.max(bytes - pdfLength(layout, 0), 0);
  while (fill > 0 && pdfLength(layout, fill) > bytes) {
    fill -= 1;
  }
  return fill;
};

export function* pdfChunks(bytes: number): Generator<Buffer> {
  const layout = pdfLayout();
  const fill = fillFor(layout, bytes);
  const xrefAt = xrefAtFor(layout, fill);
  const trailer = trailerOf(layout.offsets, xrefAt);
  const padding = Math.max(bytes - xrefAt - trailer.length, 0);
  yield Buffer.from(layout.objects + fillerHead(fill), 'latin1');
  yield* filler(fill, PDF_FILLER);
  yield Buffer.from(`${FILLER_TAIL}${trailer}${'\n'.repeat(padding)}`, 'latin1');
}

export function* htmlChunks(bytes: number): Generator<Buffer> {
  yield Buffer.from(HTML_HEAD, 'latin1');
  yield* filler(Math.max(bytes - HTML_HEAD.length - HTML_TAIL.length, 0), HTML_FILLER);
  yield Buffer.from(HTML_TAIL, 'latin1');
}

const encodedLines = (bytes: Buffer): string =>
  bytes.toString('base64').replace(BASE64_LINE, '$&\r\n');

export function* base64Lines(chunks: Iterable<Buffer>): Generator<Buffer> {
  let carry = Buffer.alloc(0);
  for (const chunk of chunks) {
    const data = carry.length === 0 ? chunk : Buffer.concat([carry, chunk]);
    const whole = data.length - (data.length % BASE64_LINE_BYTES);
    if (whole > 0) {
      yield Buffer.from(encodedLines(data.subarray(0, whole)), 'latin1');
    }
    carry = Buffer.from(data.subarray(whole));
  }
  if (carry.length > 0) {
    yield Buffer.from(`${carry.toString('base64')}\r\n`, 'latin1');
  }
}
