import type { AgentRun, AgentRunNeed, AgentWorkRequest, HermesWorkRef } from '@relay/shared/domain';
import { AgentSourceError } from '../core/agent-source-error';
import { eventListOf, runEventOf } from '../core/run-event';
import type { HermesSocket } from './hermes-socket';
import { type EventPosition, lookBack } from './work/hermes-attachment';
import { RequestBook } from './work/request-book';

const TEXT_LIMIT = 500;
const LOOKBACKS = [50, 0];
const UNSEEN = 'unseen';

interface Followed {
  readonly position: EventPosition;
  readonly book: RequestBook;
}

export type HermesAsked = Pick<AgentRun, 'events'> & { readonly need: AgentRunNeed };

export const UNKNOWN_ASK: HermesAsked = {
  need: { kind: 'other', text: null, expiresAt: null },
  events: null,
};

const kindOf = ({ id, kind }: AgentWorkRequest): AgentRunNeed['kind'] => {
  if (kind === 'permission' || id.startsWith('approval:')) {
    return 'permission';
  }
  return kind === 'question' || id.startsWith('clarify:') ? 'question' : 'other';
};

const askedIn = (book: RequestBook): HermesAsked => {
  const request = book.open()[0]?.view;
  if (request === undefined || request.id === UNSEEN || request.kind === 'review') {
    return UNKNOWN_ASK;
  }
  const text = request.text.trim().slice(0, TEXT_LIMIT) || null;
  return {
    need: { kind: kindOf(request), text, expiresAt: null },
    events: eventListOf(runEventOf('request', request.id)),
  };
};

export class HermesNeeds {
  private readonly followed = new Map<string, Map<string, Followed>>();

  async read(
    socket: HermesSocket,
    profile: string,
    waiting: readonly string[],
  ): Promise<ReadonlyMap<string, HermesAsked>> {
    const before = this.followed.get(profile);
    const current = new Map<string, Followed>();
    const needs = await Promise.all(
      waiting.map(async (sessionId) => {
        const ref: HermesWorkRef = { source: 'hermes', profile, sessionId };
        const followed = await this.follow(socket, ref, before?.get(sessionId));
        if (followed === null) {
          return [sessionId, UNKNOWN_ASK] as const;
        }
        current.set(sessionId, followed);
        return [sessionId, askedIn(followed.book)] as const;
      }),
    );
    this.followed.set(profile, current);
    return new Map(needs);
  }

  keepOnly(profiles: ReadonlySet<string>): void {
    [...this.followed.keys()]
      .filter((profile) => !profiles.has(profile))
      .forEach((profile) => {
        this.followed.delete(profile);
      });
  }

  private async follow(
    socket: HermesSocket,
    ref: HermesWorkRef,
    before: Followed | undefined,
  ): Promise<Followed | null> {
    const found = await lookBack(
      socket,
      ref,
      ref.sessionId,
      before?.position ?? null,
      LOOKBACKS,
    ).catch((error: unknown) => {
      if (error instanceof AgentSourceError) {
        return null;
      }
      throw error;
    });
    if (found === null) {
      return null;
    }
    const { replay, isContinued } = found;
    const book = isContinued && before !== undefined ? before.book : new RequestBook();
    book.observe('waiting');
    replay.events.forEach(({ type, payload }) => {
      book.apply(type, payload ?? {});
    });
    book.reask(replay.open_requests ?? []);
    return { book, position: { epoch: replay.replay_epoch, sequence: replay.latest_seq } };
  }
}
