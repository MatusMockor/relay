const EVENT_LIMIT = 600;

export const runEventOf = (
  kind: 'run' | 'turn' | 'request' | 'approval' | 'interaction' | 'decision' | 'review',
  ...ids: readonly (string | number | null | undefined)[]
): string | null =>
  ids.some((id) => id === null || id === undefined || id === '')
    ? null
    : [kind, ...ids].join(':').slice(0, EVENT_LIMIT);

export const eventListOf = (event: string | null): string[] | null =>
  event === null ? null : [event];
