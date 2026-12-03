declare module 'process/browser.js' {
  interface BrowserProcess {
    nextTick: (callback: (...args: unknown[]) => void, ...args: unknown[]) => void;
    env: Record<string, string | undefined>;
    argv: string[];
    browser: boolean;
    title: string;
    version: string;
    versions: Record<string, string>;
    platform: string;
    emitWarning: (...args: unknown[]) => void;
    cwd: () => string;
  }
  const browserProcess: BrowserProcess;
  export default browserProcess;
}

declare module 'util/util.js' {
  const util: {
    format: (format?: unknown, ...args: unknown[]) => string;
    inspect: (value: unknown, options?: object) => string;
    inherits: (constructor: unknown, superConstructor: unknown) => void;
    promisify: (
      original: (...args: never[]) => unknown,
    ) => (...args: unknown[]) => Promise<unknown>;
    callbackify: (
      original: (...args: unknown[]) => Promise<unknown>,
    ) => (...args: unknown[]) => void;
    deprecate: <Fn extends (...args: never[]) => unknown>(fn: Fn, message: string) => Fn;
    debuglog: (section: string) => (...args: unknown[]) => void;
    types: Record<string, (value: unknown) => boolean>;
  };
  export default util;
}

declare module 'url/url.js' {
  interface LegacyUrl {
    protocol: string | null;
    slashes: boolean | null;
    auth: string | null;
    host: string | null;
    port: string | null;
    hostname: string | null;
    hash: string | null;
    search: string | null;
    query: string | Record<string, unknown> | null;
    pathname: string | null;
    path: string | null;
    href: string;
  }
  const url: {
    parse: (input: string, parseQueryString?: boolean, slashesDenoteHost?: boolean) => LegacyUrl;
    resolve: (from: string, to: string) => string;
    resolveObject: (from: string | LegacyUrl, to: string) => LegacyUrl;
    format: (input: string | Partial<LegacyUrl>) => string;
    Url: new () => LegacyUrl;
  };
  export default url;
}

declare module '@ungap/structured-clone' {
  const structuredClone: <Value>(value: Value, options?: { transfer?: unknown[] }) => Value;
  export default structuredClone;
}

declare module 'whatwg-url-without-unicode' {
  export const URL: typeof globalThis.URL;
  export const URLSearchParams: typeof globalThis.URLSearchParams;
}

declare module 'event-target-shim' {
  export const Event: typeof globalThis.Event;
  export const EventTarget: typeof globalThis.EventTarget;
}

declare module 'readable-stream' {
  type StreamCallback = (error?: Error | null) => void;
  type StreamListener = (...args: never[]) => void;

  export interface DuplexOptions {
    allowHalfOpen?: boolean;
    emitClose?: boolean;
    autoDestroy?: boolean;
    decodeStrings?: boolean;
    highWaterMark?: number;
  }

  export class Duplex {
    constructor(options?: DuplexOptions);
    readonly destroyed: boolean;
    readonly readable: boolean;
    readonly writable: boolean;
    readonly readableLength: number;
    readonly writableLength: number;
    push(chunk: Uint8Array | null): boolean;
    read(size?: number): unknown;
    pause(): this;
    resume(): this;
    pipe<Destination>(destination: Destination, options?: { end?: boolean }): Destination;
    unpipe(destination?: unknown): this;
    setEncoding(encoding: string): this;
    write(chunk: Uint8Array | string, callback?: StreamCallback): boolean;
    write(chunk: Uint8Array | string, encoding: string, callback?: StreamCallback): boolean;
    end(callback?: () => void): this;
    end(chunk: Uint8Array | string, callback?: () => void): this;
    destroy(error?: Error): this;
    emit(event: string | symbol, ...args: unknown[]): boolean;
    on(event: string | symbol, listener: StreamListener): this;
    once(event: string | symbol, listener: StreamListener): this;
    off(event: string | symbol, listener: StreamListener): this;
    removeListener(event: string | symbol, listener: StreamListener): this;
    removeAllListeners(event?: string | symbol): this;
    listenerCount(event: string | symbol): number;
    _read(size: number): void;
    _write(chunk: unknown, encoding: string, callback: StreamCallback): void;
    _final(callback: StreamCallback): void;
    _destroy(error: Error | null, callback: StreamCallback): void;
  }
}
