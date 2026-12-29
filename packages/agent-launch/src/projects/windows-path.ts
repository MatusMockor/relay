const WINDOWS_ROOT = /^(?:[a-z]:[\\/]|\\\\)/i;

export const isWindowsPath = (path: string): boolean => WINDOWS_ROOT.test(path);
