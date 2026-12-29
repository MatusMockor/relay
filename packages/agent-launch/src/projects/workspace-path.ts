import { posix, win32, type PlatformPath } from 'node:path';

export const MAX_PATH_LENGTH = 1024;

const WINDOWS_ROOT = /^(?:[a-z]:[\\/]|\\\\)/i;
const TRAILING_SEPARATORS = /(?<=[^/])\/+$/;
const HIDDEN_CHARACTERS = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

export const isWindowsPath = (path: string): boolean => WINDOWS_ROOT.test(path);

const flavourOf = (path: string): PlatformPath => (isWindowsPath(path) ? win32 : posix);

export const normalizeWorkspaceRoot = (value: string): string | null => {
  const flavour = flavourOf(value);
  const isReadable = value === value.trim() && !HIDDEN_CHARACTERS.test(value);
  if (value.length > MAX_PATH_LENGTH || !isReadable || !flavour.isAbsolute(value)) {
    return null;
  }
  const { base, dir } = flavour.parse(flavour.normalize(value));
  return base === '' ? null : flavour.join(dir, base);
};

export const folderNameOf = (path: string): string => flavourOf(path).basename(path);

const comparable = (path: string): string =>
  isWindowsPath(path) ? win32.join(path, '.').toLowerCase() : path.replace(TRAILING_SEPARATORS, '');

export const isSameWorkspace = (left: string | null, right: string): boolean =>
  left !== null && comparable(left) === comparable(right);

const sharedStart = (left: readonly string[], right: readonly string[]): string[] => {
  const difference = left.findIndex((segment, index) => segment !== right[index]);
  return left.slice(0, difference === -1 ? left.length : difference);
};

export const commonParentOf = (paths: readonly string[]): string | null => {
  const roots = paths.flatMap((path) => normalizeWorkspaceRoot(path) ?? []);
  const [first] = roots;
  if (first === undefined) {
    return null;
  }
  const flavour = flavourOf(first);
  const parents = roots.map((root) => flavour.dirname(root).split(flavour.sep));
  const [start = [], ...others] = parents;
  return normalizeWorkspaceRoot(others.reduce(sharedStart, start).join(flavour.sep));
};
