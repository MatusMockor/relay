import { delimiter, dirname } from 'node:path';

export const pathWithExecutable = (
  executable: string,
  currentPath: string = process.env.PATH ?? '',
): string => [dirname(executable), currentPath].join(delimiter);
