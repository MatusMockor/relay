import { z } from 'zod';

const TypedSchema = z.object({ type: z.string() });

const typeNote = (raw: unknown, knownTypes: ReadonlySet<string>): string => {
  const typed = TypedSchema.safeParse(raw);
  if (!typed.success) {
    return '';
  }
  if (!knownTypes.has(typed.data.type)) {
    return ' (unknown type)';
  }
  return ` (type "${typed.data.type}")`;
};

export const describeMalformed = (
  direction: string,
  raw: unknown,
  knownTypes: ReadonlySet<string>,
): string => `Dropped a malformed message ${direction}${typeNote(raw, knownTypes)}`;
