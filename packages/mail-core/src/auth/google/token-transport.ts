export type FetchFunction = typeof fetch;

export interface TokenHttpResponse {
  readonly status: number;
  readonly body: unknown;
}

export interface TokenTransport {
  postForm(url: string, form: Readonly<Record<string, string>>): Promise<TokenHttpResponse>;
}

export const fetchTokenTransport = (
  fetchFn: FetchFunction = fetch,
  timeoutMs = 15_000,
): TokenTransport => ({
  postForm: async (url, form) => {
    const response = await fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams(form),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body: unknown = await response.json().catch(() => null);
    return { status: response.status, body };
  },
});
