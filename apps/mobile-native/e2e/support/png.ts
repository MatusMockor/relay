import { crc32, deflateSync } from 'node:zlib';

export interface Rgb {
  readonly red: number;
  readonly green: number;
  readonly blue: number;
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const RGB_COLOR_TYPE = 2;
const BIT_DEPTH = 8;

const chunk = (type: string, data: Buffer): Buffer => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
};

const header = (width: number, height: number): Buffer => {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width, 0);
  data.writeUInt32BE(height, 4);
  data.writeUInt8(BIT_DEPTH, 8);
  data.writeUInt8(RGB_COLOR_TYPE, 9);
  return data;
};

const scanlines = (width: number, height: number, { red, green, blue }: Rgb): Buffer => {
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x += 1) {
    row.writeUInt8(red, 1 + x * 3);
    row.writeUInt8(green, 2 + x * 3);
    row.writeUInt8(blue, 3 + x * 3);
  }
  return Buffer.concat(Array.from({ length: height }, () => row));
};

export const solidPng = (width: number, height: number, color: Rgb): Buffer =>
  Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header(width, height)),
    chunk('IDAT', deflateSync(scanlines(width, height, color))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
