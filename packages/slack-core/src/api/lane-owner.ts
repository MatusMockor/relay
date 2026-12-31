import { createHash } from 'node:crypto';

export type LaneOwner = string & { readonly __laneOwner: true };

export const laneOwnerOf = (token: string): LaneOwner =>
  createHash('sha256').update(token).digest('hex') as LaneOwner;
