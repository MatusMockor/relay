import { isIPv4Literal, isIPv6Literal } from './ipv6';
import { type RelayConnectOptions, RelaySocket } from './relay-socket';

export interface ConnectArguments {
  readonly options: object;
  readonly listener: (() => void) | undefined;
}

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

export const isIPv4 = (input: unknown): boolean =>
  typeof input === 'string' && isIPv4Literal(input);

export const isIPv6 = (input: unknown): boolean =>
  typeof input === 'string' && isIPv6Literal(input);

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
  const extra = [second, third].find(isObject) ?? {};
  const host = typeof second === 'string' ? { host: second } : {};
  return { options: { port: first, ...host, ...extra }, listener };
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
