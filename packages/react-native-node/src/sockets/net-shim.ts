import { type RelayConnectOptions, RelaySocket } from './relay-socket';

export interface ConnectArguments {
  readonly options: object;
  readonly listener: (() => void) | undefined;
}

const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const IPV6 = /^(?=.*:)[0-9a-f:]+(?::(?:\d{1,3}\.){3}\d{1,3})?(?:%[\w.-]+)?$/i;

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

export const isIPv4 = (input: unknown): boolean => typeof input === 'string' && IPV4.test(input);

export const isIPv6 = (input: unknown): boolean =>
  typeof input === 'string' && IPV6.test(input) && (input.match(/::/g) ?? []).length <= 1;

export const isIP = (input: unknown): number => {
  if (isIPv4(input)) {
    return 4;
  }
  return isIPv6(input) ? 6 : 0;
};

export const connectArguments = (args: readonly unknown[]): ConnectArguments => {
  const listener = args.find((value): value is () => void => typeof value === 'function');
  const [first, second, third] = args;
  if (isObject(first)) {
    return { options: first, listener };
  }
  const extra = [third, second].find(isObject) ?? {};
  const host = typeof second === 'string' ? second : undefined;
  return { options: { ...extra, port: first, host }, listener };
};

const textOption = (options: object, key: string): string | undefined => {
  const value: unknown = Reflect.get(options, key);
  return typeof value === 'string' && value !== '' ? value : undefined;
};

export const relayConnectOptions = (
  options: object,
  fallbackHost = 'localhost',
): RelayConnectOptions => {
  const host = textOption(options, 'host') ?? fallbackHost;
  const servername = textOption(options, 'servername');
  const port = Number(Reflect.get(options, 'port'));
  return servername === undefined || isIP(servername) !== 0
    ? { host, port }
    : { host, port, servername };
};

export class Socket extends RelaySocket {
  connect(...args: unknown[]): this {
    const { options, listener } = connectArguments(args);
    if (listener !== undefined) {
      this.once('connect', listener);
    }
    return this.open(relayConnectOptions(options), false);
  }
}

export const connect = (...args: unknown[]): Socket => new Socket().connect(...args);

export const createConnection = connect;

export default { Socket, connect, createConnection, isIP, isIPv4, isIPv6 };
