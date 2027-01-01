export interface OwnMessage {
  readonly text: string;
  readonly files: readonly string[];
  readonly hasContext: boolean;
}

interface Attached {
  readonly name: string;
  readonly isPlaceholder: boolean;
}

const MAX_FILES = 500;
const MAX_NAME = 255;
const IMAGE = 'obrázok';

const ATTACHED_CONTEXT = /(?:^|\n)--- Attached Context ---\s*\n/;
const CONTEXT_WARNINGS = /(?:^|\n)--- Context Warnings ---[\s\S]*$/;
const CODE_BLOCKS = /(```[\s\S]*?(?:```|$))/;
const QUOTED = '(?:`[^`\\n]+`|"[^"\\n]+"|\'[^\'\\n]+\')(?::\\d+(?:-\\d+)?)?';
const REFERENCE_LINE = new RegExp(`^@(?:file|folder|image):(${QUOTED}|\\S+)$`);
const MEDIA_LINE = /^\[(?:Image|Audio|Video) attached(?: at)?: ([^\]|]+?)(?: \|[^\]]*)?\]$/;
const IMAGE_PLACEHOLDER = /^\[(?:image|screenshot)\]$/;
const INLINE_REFERENCE = new RegExp(`(?<![\\w/])@(?:file|folder|image):(${QUOTED}|\\S+)`, 'g');
const CLOSING_MARKS = '.,;:!?)]';
const SERVER_PATH = /^(?:\/|~\/|[a-z]:[\\/]|\\\\)/i;
const GENERATED_IMAGE = /^upload_[a-z0-9_]{8}(\.[a-z0-9]+)?$/;

const pathOf = (value: string): string => /^([`"'])(.+)\1/.exec(value)?.[2] ?? value;

const nameOf = (path: string): string => {
  const name = path.split(/[\\/]/).findLast((part) => part !== '') ?? path;
  const generated = GENERATED_IMAGE.exec(name);
  return (generated === null ? name : `${IMAGE}${generated[1] ?? ''}`).slice(0, MAX_NAME);
};

const attachedBy = (line: string): Attached | null => {
  const written = line.trim();
  if (IMAGE_PLACEHOLDER.test(written)) {
    return { name: IMAGE, isPlaceholder: true };
  }
  const value = REFERENCE_LINE.exec(written)?.[1] ?? MEDIA_LINE.exec(written)?.[1];
  return value === undefined ? null : { name: nameOf(pathOf(value)), isPlaceholder: false };
};

const closingMarksOf = (path: string): string => {
  let end = path.length;
  while (end > 0 && CLOSING_MARKS.includes(path.charAt(end - 1))) {
    end -= 1;
  }
  return path.slice(end);
};

const withoutInlinePaths = (line: string, attached: Attached[]): string =>
  line.replace(INLINE_REFERENCE, (reference: string, value: string) => {
    const path = pathOf(value);
    if (!SERVER_PATH.test(path)) {
      return reference;
    }
    const marks = path === value ? closingMarksOf(path) : '';
    const name = nameOf(path.slice(0, path.length - marks.length));
    attached.push({ name, isPlaceholder: false });
    return `${name}${marks}`;
  });

const withoutReferences = (prose: string, attached: Attached[]): string =>
  prose
    .split('\n')
    .flatMap((line) => {
      const file = attachedBy(line);
      if (file === null) {
        return [withoutInlinePaths(line, attached)];
      }
      attached.push(file);
      return [];
    })
    .join('\n');

const attachedBelow = (context: string): Attached[] => {
  const lines = context.trimEnd().split('\n');
  const end = lines.findLastIndex((line) => attachedBy(line) === null);
  return lines.slice(end + 1).flatMap((line) => attachedBy(line) ?? []);
};

export const readOwnMessage = (stored: string): OwnMessage => {
  const marker = ATTACHED_CONTEXT.exec(stored);
  const written = stored.slice(0, marker?.index ?? stored.length).replace(CONTEXT_WARNINGS, '');
  const attached: Attached[] = [];
  const text = written
    .split(CODE_BLOCKS)
    .map((part, index) => (index % 2 === 0 ? withoutReferences(part, attached) : part))
    .join('')
    .trim();
  const below = marker === null ? [] : attachedBelow(stored.slice(marker.index + marker[0].length));
  const all = [...attached, ...below];
  const named = all.filter(({ isPlaceholder }) => !isPlaceholder);
  return {
    text,
    files: (named.length === 0 ? all : named).slice(0, MAX_FILES).map(({ name }) => name),
    hasContext: marker !== null,
  };
};

export const ownPreview = (preview: string | null | undefined): string | null => {
  const { text, files } = readOwnMessage(preview ?? '');
  return text || files.join(', ') || null;
};
