import type { AgentWorkWrite, HermesWorkRef } from '@relay/shared/domain';
import { changedWork } from '../../work/agent-work-error';
import type { AgentWorkReplyOf } from '../../work/agent-work-source';
import { eventsSince } from './hermes-attachment';
import { type QueueFacts, replyKeyOf } from './held-queue';
import type { HermesSessionWriter, WriteSession } from './hermes-session-writer';
import { HermesSessionInfoSchema, type HermesSnapshot } from './hermes-work-schemas';
import { asUnsent, isAdmitted, preparePrompt } from './prompt-sender';
import { UnconfirmedWrites } from './write-outcome';

const UNCERTAIN = 'Hermes nepotvrdil prijatie správy. Skontroluj, či je už v rozhovore.';

const queueOf = ({ pending, queue_held }: HermesSnapshot): QueueFacts => ({
  pending,
  isHeld: queue_held === true,
});

const queueAfterUploads = async (
  { socket, snapshot }: WriteSession,
  ref: HermesWorkRef,
): Promise<QueueFacts> => {
  const { session_id, replay_epoch: epoch, last_sequence: sequence } = snapshot;
  const replay = await eventsSince(socket, ref, session_id, { epoch, sequence }).catch(asUnsent);
  if (replay.snapshot_required) {
    throw changedWork();
  }
  return replay.events
    .filter(({ type }) => type === 'session.info')
    .reduce((known, { payload }) => {
      const { data } = HermesSessionInfoSchema.safeParse(payload);
      return {
        pending: data?.pending ?? known.pending,
        isHeld: data?.queue_held ?? known.isHeld,
      };
    }, queueOf(snapshot));
};

export class HermesReplies {
  private readonly unconfirmed = new UnconfirmedWrites();

  constructor(private readonly writer: HermesSessionWriter) {}

  send(
    { ref, text, files, requestKey, replyKey }: AgentWorkReplyOf<'hermes'>,
    signal: AbortSignal,
  ): Promise<AgentWorkWrite<null>> {
    const prompt = { ref, text, files, key: requestKey };
    return this.writer.attached(ref, signal, async (session) => {
      const { socket, snapshot } = session;
      const isAsShown = replyKeyOf(queueOf(snapshot)) === replyKey;
      const mayBeSent = this.unconfirmed.has(requestKey) || !isAsShown;
      if (mayBeSent && (await isAdmitted(socket, snapshot, prompt))) {
        return { status: 'done', value: null };
      }
      if (!isAsShown) {
        throw changedWork();
      }
      const submit = await preparePrompt(socket, snapshot, prompt);
      if (files.length > 0 && replyKeyOf(await queueAfterUploads(session, ref)) !== replyKey) {
        throw changedWork();
      }
      return this.unconfirmed.confirm(requestKey, submit, UNCERTAIN);
    });
  }
}
