import { createHash } from 'node:crypto';
import type { LaunchSource } from '../contract';

export const createSourceFingerprint = ({ container, messages }: LaunchSource): string =>
  createHash('sha256')
    .update(
      JSON.stringify([
        container.kind,
        container.containerId,
        messages.map(({ id }) => id).toSorted(),
      ]),
    )
    .digest('hex');
