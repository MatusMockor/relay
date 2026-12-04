export const EOL = '\n';
export const hostname = (): string => 'relay-mobile.local';
export const networkInterfaces = (): Record<string, unknown[]> | undefined => undefined;
export const platform = (): string => 'ios';
export const type = (): string => 'iOS';
export const release = (): string => '';
export const tmpdir = (): string => '/tmp';
export const homedir = (): string => '/';
export const endianness = (): string => 'LE';
export const cpus = (): never[] => [];

export default {
  EOL,
  hostname,
  networkInterfaces,
  platform,
  type,
  release,
  tmpdir,
  homedir,
  endianness,
  cpus,
};
