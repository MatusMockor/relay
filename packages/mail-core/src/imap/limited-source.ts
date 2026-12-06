import type { RawMessage } from '@relay/engine';
import type { FetchMessageObject } from 'imapflow';
import type { LabelReading } from './gmail-labels';
import { toRawMessage } from './raw-message';

export type SourceOutcome =
  | { readonly kind: 'source'; readonly message: RawMessage }
  | { readonly kind: 'summary'; readonly uid: number };

export const limitedSource = (
  path: string,
  fetched: FetchMessageObject,
  reading: LabelReading,
  maxSourceBytes: number,
): SourceOutcome => {
  const message = toRawMessage(path, fetched, reading);
  if (message === null || message.source.byteLength > maxSourceBytes) {
    return { kind: 'summary', uid: fetched.uid };
  }
  return { kind: 'source', message };
};
