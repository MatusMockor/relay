import type { AgentWorkWrite, HermesWorkRef } from '@relay/shared/domain';
import type { AgentWorkStartOf } from '../../work/agent-work-source';
import { detachConversation } from './hermes-attachment';
import type { HermesSessionWriter } from './hermes-session-writer';
import { HermesUnsent } from './hermes-work-errors';
import { type HermesSnapshot, HermesSnapshotSchema } from './hermes-work-schemas';
import type { HermesWorkSocket } from './hermes-work-socket';
import { isAdmitted, type OutgoingPrompt, preparePrompt } from './prompt-sender';
import { confirmed, uncertain } from './write-outcome';

const SURFACE = 'tui';
const UNCERTAIN =
  'Hermes nepotvrdil založenie rozhovoru. Opätovné odoslanie nadviaže na ten istý rozhovor.';

export class HermesStarts {
  constructor(private readonly writer: HermesSessionWriter) {}

  start(
    { work, requestKey }: AgentWorkStartOf<'hermes'>,
    signal: AbortSignal,
  ): Promise<AgentWorkWrite<HermesWorkRef>> {
    const { profile, text, files } = work;
    return this.writer.connected(signal, async (socket) => {
      const created = await confirmed(() => this.create(socket, profile, requestKey), UNCERTAIN);
      if (created.status === 'uncertain') {
        return created;
      }
      const snapshot = created.value;
      const ref: HermesWorkRef = { source: 'hermes', profile, sessionId: snapshot.session_id };
      const sent = await this.submit(socket, snapshot, { ref, text, files, key: requestKey });
      if (sent.status === 'uncertain') {
        return sent;
      }
      await detachConversation(socket, ref, snapshot).catch(() => undefined);
      return { status: 'done', value: ref };
    });
  }

  private create(
    socket: HermesWorkSocket,
    profile: string,
    requestKey: string,
  ): Promise<HermesSnapshot> {
    return socket.call(
      'session.create',
      { profile, source: SURFACE, request_id: requestKey },
      HermesSnapshotSchema,
    );
  }

  private async submit(
    socket: HermesWorkSocket,
    snapshot: HermesSnapshot,
    prompt: OutgoingPrompt,
  ): Promise<AgentWorkWrite<null>> {
    try {
      if (await isAdmitted(socket, snapshot, prompt)) {
        return { status: 'done', value: null };
      }
      return await confirmed(await preparePrompt(socket, snapshot, prompt), UNCERTAIN);
    } catch (error) {
      if (socket.isOpen && !(error instanceof HermesUnsent)) {
        throw error;
      }
      return uncertain(UNCERTAIN);
    }
  }
}
