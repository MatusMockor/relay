import { ForbiddenCallError } from '../core/agent-source-error';
import type { HttpCall, HttpReply, HttpTransport } from './http-transport';

export interface AllowedCall {
  readonly method: HttpCall['method'];
  readonly path: RegExp;
  readonly params?: readonly string[];
}

export class AllowlistTransport implements HttpTransport {
  constructor(
    private readonly inner: HttpTransport,
    private readonly origin: string,
    private readonly allowed: readonly AllowedCall[],
  ) {}

  send(call: HttpCall): Promise<HttpReply> {
    if (!this.allows(call)) {
      return Promise.reject(new ForbiddenCallError(`${call.method} ${call.url.pathname}`));
    }
    return this.inner.send(call);
  }

  private allows({ method, url }: HttpCall): boolean {
    if (url.origin !== this.origin) {
      return false;
    }
    const params = [...url.searchParams.keys()];
    return this.allowed.some(
      (rule) =>
        rule.method === method &&
        rule.path.test(url.pathname) &&
        params.every((param) => rule.params?.includes(param) === true),
    );
  }
}
