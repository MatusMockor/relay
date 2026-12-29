export type ImageMimeType = 'image/gif' | 'image/jpeg' | 'image/png' | 'image/webp';

interface Signature {
  mimeType: ImageMimeType;
  parts: readonly { offset: number; bytes: Buffer }[];
}

const startsWith = (mimeType: ImageMimeType, bytes: Buffer): Signature => ({
  mimeType,
  parts: [{ offset: 0, bytes }],
});

const SIGNATURES: readonly Signature[] = [
  startsWith('image/png', Buffer.from('89504e470d0a1a0a', 'hex')),
  startsWith('image/jpeg', Buffer.from('ffd8ff', 'hex')),
  startsWith('image/gif', Buffer.from('GIF87a')),
  startsWith('image/gif', Buffer.from('GIF89a')),
  {
    mimeType: 'image/webp',
    parts: [
      { offset: 0, bytes: Buffer.from('RIFF') },
      { offset: 8, bytes: Buffer.from('WEBP') },
    ],
  },
];

const PNG_HEADER_LENGTH = 33;
const PNG_HEADER = Buffer.from('0000000d49484452', 'hex');

const hasPngSize = (content: Buffer): boolean =>
  content.length >= PNG_HEADER_LENGTH &&
  content.subarray(8, 16).equals(PNG_HEADER) &&
  content.readUInt32BE(16) > 0 &&
  content.readUInt32BE(20) > 0;

const IMAGE_TYPES: ReadonlySet<string> = new Set(SIGNATURES.map(({ mimeType }) => mimeType));
const UNSPECIFIC_TYPES = new Set(['', 'application/octet-stream', 'binary/octet-stream']);
const ALIASES: ReadonlyMap<string, string> = new Map([['image/jpg', 'image/jpeg']]);

const normalizeType = (value: string): string => {
  const type = (value.split(';')[0] ?? '').trim().toLowerCase();
  return ALIASES.get(type) ?? type;
};

export const isImageType = (value: string): boolean => IMAGE_TYPES.has(normalizeType(value));

export const isUnspecificType = (value: string): boolean =>
  UNSPECIFIC_TYPES.has(normalizeType(value));

export const imageFormatOf = (file: Uint8Array): ImageMimeType | null => {
  const content = Buffer.from(file.buffer, file.byteOffset, file.byteLength);
  const found = SIGNATURES.find(({ parts }) =>
    parts.every(({ offset, bytes }) =>
      content.subarray(offset, offset + bytes.length).equals(bytes),
    ),
  );
  if (found === undefined || (found.mimeType === 'image/png' && !hasPngSize(content))) {
    return null;
  }
  return found.mimeType;
};

export const contradicts = (contentType: string | null, format: ImageMimeType): boolean => {
  const type = contentType ?? '';
  return !isUnspecificType(type) && normalizeType(type) !== format;
};
