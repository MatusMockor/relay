import type { InteractionHandle } from '../rest/interaction-api';

export const timeUntilDefer = ({ receivedAt }: InteractionHandle, deferAfterMs: number): number =>
  Math.max(0, receivedAt + deferAfterMs - performance.now());
