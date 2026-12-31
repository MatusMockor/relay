export type SourceReport = 'connected' | 'missing' | 'unavailable' | 'loading' | 'failed';

interface Answer<Data> {
  readonly data: Data | undefined;
  readonly isError: boolean;
  readonly fetchStatus: string;
}

export const reportOf = <Data>(
  answer: Answer<Data>,
  connected: (data: Data) => boolean,
): SourceReport => {
  if (answer.data !== undefined) {
    return connected(answer.data) ? 'connected' : 'missing';
  }
  return answer.isError || answer.fetchStatus === 'paused' ? 'failed' : 'loading';
};

export const isFilled = (items: readonly unknown[]): boolean => items.length > 0;
