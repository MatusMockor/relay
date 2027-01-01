import { z } from 'zod';
import { changedWork } from '../../work/agent-work-error';
import type { AgentWorkStopOf } from '../../work/agent-work-source';
import { UnconfirmedWorkError } from '../../work/unconfirmed-work-error';
import type { HermesSessionWriter } from './hermes-session-writer';
import { HermesLostReply, isRefusal } from './hermes-work-errors';

const unconfirmed = (error: unknown): never => {
  if (error instanceof HermesLostReply) {
    throw new UnconfirmedWorkError('Hermes nepotvrdil zastavenie. Skontroluj, či pracuje.');
  }
  if (isRefusal(error, 'stale_generation')) {
    throw changedWork();
  }
  throw error;
};

export class HermesStops {
  constructor(private readonly writer: HermesSessionWriter) {}

  async stop({ ref, stopKey }: AgentWorkStopOf<'hermes'>, signal: AbortSignal): Promise<void> {
    await this.writer.attached(ref, signal, async ({ socket, snapshot }) => {
      const { execution_generation, running, session_id, queue_held } = snapshot;
      if (!running) {
        return;
      }
      if (String(execution_generation) !== stopKey) {
        throw changedWork();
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
