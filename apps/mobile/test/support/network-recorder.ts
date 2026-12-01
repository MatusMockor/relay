import { vi } from 'vitest';

export interface NetworkRecorder {
  readonly requests: string[];
}

export const recordNetwork = (): NetworkRecorder => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
    requests.push(`fetch ${input instanceof Request ? input.url : input.toString()}`);
    return Promise.reject(new TypeError('offline'));
  });
  vi.stubGlobal(
    'XMLHttpRequest',
    class extends XMLHttpRequest {
      override open(_method: string, url: string | URL): void {
        requests.push(`XMLHttpRequest ${url.toString()}`);
      }
      override send(): void {
        requests.push('XMLHttpRequest send');
      }
    },
  );
  vi.stubGlobal(
    'WebSocket',
    class extends EventTarget {
      constructor(url: string | URL) {
        super();
        requests.push(`WebSocket ${url.toString()}`);
      }
    },
  );
  return { requests };
};
