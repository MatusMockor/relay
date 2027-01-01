import type { HermesWorkRef } from '@relay/shared/domain';
import { z } from 'zod';
import { UnconfirmedWorkError } from '../../work/unconfirmed-work-error';
import type { HermesSessionWriter } from './hermes-session-writer';
import { HermesLostReply, HermesRefusal } from './hermes-work-errors';

const unconfirmed = (error: unknown): never => {
  if (error instanceof HermesLostReply) {
    throw new UnconfirmedWorkError('Hermes nepotvrdil zastavenie. Skontroluj, či pracuje.');
  }
  throw error;
};

export class HermesStops {
  constructor(private readonly writer: HermesSessionWriter) {}

  async stop(ref: HermesWorkRef, seen: number | null, signal: AbortSignal): Promise<void> {
    await this.writer.attached(ref, signal, async ({ socket, snapshot }) => {
      const { execution_generation, running, session_id, queue_held } = snapshot;
      if (!running) {
        return;
      }
      if (seen !== null && seen !== execution_generation) {
        throw new HermesRefusal('stale_generation');
      }
      const hold = queue_held === null || queue_held === undefined ? {} : { hold_queue: true };
      await socket
        .call(
          'session.interrupt',
          { session_id, profile: ref.profile, execution_generation, ...hold },
          z.unknown(),
        )
        .catch(unconfirmed);
    });
  }
}
