import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { transferDecoder } from '../../src/imap/transfer-decoders';

const decodedAt = (encoding: string, encoded: Buffer, split: number): Buffer => {
  const decoder = transferDecoder(encoding);
  return Buffer.concat([
    decoder.write(encoded.subarray(0, split)),
    decoder.write(encoded.subarray(split)),
    decoder.end(),
  ]);
};

const everySplit = (encoding: string, encoded: Buffer): Buffer[] =>
  Array.from({ length: encoded.length + 1 }, (_, split) => decodedAt(encoding, encoded, split));

describe('streaming transfer decoders', () => {
  it('decodes quoted-printable the same way at every chunk boundary', () => {
    const encoded = Buffer.from(
      'Ahoj=20sv=C4=9Bte=\r\nkoniec \r\nriadok  \nrovn=E1 =3D\t\r\nposledny=',
      'latin1',
    );
    const expected = Buffer.concat([
      Buffer.from('Ahoj sv', 'latin1'),
      Buffer.from([0xc4, 0x9b]),
      Buffer.from('tekoniec \r\nriadok\nrovn', 'latin1'),
      Buffer.from([0xe1]),
      Buffer.from(' =\t\r\nposledny', 'latin1'),
    ]);

    const decoded = everySplit('quoted-printable', encoded);

    expect(decoded.filter((bytes) => !bytes.equals(expected))).toEqual([]);
  });

  it('decodes long runs of blanks inside a quoted-printable line in chunks', () => {
    const text = `${' '.repeat(300_000)}x\r\n`;
    const encoded = Buffer.from(text, 'latin1');
    const decoder = transferDecoder('quoted-printable');

    const chunks = Array.from({ length: Math.ceil(encoded.length / 65_536) }, (_, index) =>
      decoder.write(encoded.subarray(index * 65_536, (index + 1) * 65_536)),
    );
    const decoded = Buffer.concat([...chunks, decoder.end()]);

    expect(decoded.toString('latin1')).toBe(text);
    expect(Math.max(...chunks.slice(0, -1).map((chunk) => chunk.length))).toBeGreaterThan(60_000);
  });

  it('decodes base64 the same way at every chunk boundary', () => {
    const content = randomBytes(120);
    const encoded = Buffer.from(
      (content.toString('base64').match(/.{1,7}/g) ?? []).join('\r\n'),
      'latin1',
    );

    const decoded = everySplit('base64', encoded);

    expect(decoded.filter((bytes) => !bytes.equals(content))).toEqual([]);
  });

  it('passes other encodings through', () => {
    const content = Buffer.from([0, 1, 2, 0xff, 13, 10]);

    expect(everySplit('binary', content).every((bytes) => bytes.equals(content))).toBe(true);
    expect(everySplit('7bit', content).every((bytes) => bytes.equals(content))).toBe(true);
  });
});
