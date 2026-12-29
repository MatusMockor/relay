import type { ChatTs } from '@relay/shared';

export interface MessageTarget {
  readonly ts: ChatTs;
  readonly serial: number;
}

let serial = 0;

export const messageTarget = (ts: ChatTs): MessageTarget => {
  serial += 1;
  return { ts, serial };
};
