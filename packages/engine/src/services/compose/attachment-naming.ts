import {
  AttachmentContentTypeSchema,
  FALLBACK_CONTENT_TYPE,
  isControlCharacter,
} from '@relay/shared/domain';

const FALLBACK_FILENAME = 'príloha';
const MAX_FILENAME_LENGTH = 255;

const codePoints = (value: string): readonly string[] => Array.from(value);

const graphemeSplitter = (): ((value: string) => readonly string[]) => {
  if (typeof Intl.Segmenter !== 'function') {
    return codePoints;
  }
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return (value) => Array.from(segmenter.segment(value), ({ segment }) => segment);
};

const graphemes = graphemeSplitter();

const printable = (value: string): string =>
  Array.from(value)
    .filter((character) => !isControlCharacter(character))
    .join('')
    .trim();

const truncated = (value: string): string =>
  graphemes(value).reduce(
    (kept, segment) => (kept.length + segment.length > MAX_FILENAME_LENGTH ? kept : kept + segment),
    '',
  );

export const attachmentFilename = (candidates: readonly (string | null)[]): string => {
  const name = candidates
    .map((candidate) => printable(candidate ?? ''))
    .find((value) => value !== '');
  return truncated(name ?? FALLBACK_FILENAME);
};

export const attachmentContentType = (value: string): string => {
  const parsed = AttachmentContentTypeSchema.safeParse(value.split(';')[0]?.trim() ?? '');
  return parsed.success ? parsed.data : FALLBACK_CONTENT_TYPE;
};
