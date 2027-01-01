import type {
  AgentWorkDocument,
  AgentWorkPage,
  AgentWorkUpload,
  AgentWorkWrite,
  HermesWorkRef,
  HermesWorkTarget,
} from '@relay/shared/domain';
import { unsupportedWork } from '../../work/agent-work-error';
import type {
  AgentWorkDecisionOf,
  AgentWorkListener,
  AgentWorkReplyOf,
  AgentWorkSource,
  AgentWorkStartOf,
} from '../../work/agent-work-source';
import { ConversationWatch, type WatchTiming } from './conversation-watch';
import type { HermesConnector } from './hermes-connector';
import { HermesDecisions } from './hermes-decisions';
import { HermesHistory } from './hermes-history';
import { readProfiles } from './hermes-profiles';
import { HermesReplies } from './hermes-replies';
import { HermesSessionWriter } from './hermes-session-writer';
import { HermesStarts } from './hermes-starts';
import { HermesStops } from './hermes-stops';
import { isRefusal } from './hermes-work-errors';
import { OpenConversations } from './open-conversations';

export interface HermesAgentWorkOptions {
  readonly connector: HermesConnector;
  readonly timing: WatchTiming;
  readonly now: () => Date;
}

export class HermesAgentWork implements AgentWorkSource<'hermes'> {
  readonly kind = 'hermes';
  private readonly open = new OpenConversations();
  private readonly writer: HermesSessionWriter;
  private readonly history: HermesHistory;
  private readonly replies: HermesReplies;
  private readonly decisions: HermesDecisions;
  private readonly stops: HermesStops;
  private readonly starts: HermesStarts;

  constructor(private readonly options: HermesAgentWorkOptions) {
    this.writer = new HermesSessionWriter(options.connector);
    this.history = new HermesHistory(this.writer);
    this.replies = new HermesReplies(this.writer);
    this.decisions = new HermesDecisions(this.writer);
    this.stops = new HermesStops(this.writer);
    this.starts = new HermesStarts(this.writer);
  }

  watch(ref: HermesWorkRef, listener: AgentWorkListener, signal: AbortSignal): Promise<void> {
    const { connector, timing, now } = this.options;
    const watch = new ConversationWatch(
      connector,
      ref,
      (event) => {
        if (event.type === 'detail') {
          this.history.remember(ref, event.detail.entries[0]?.id, watch.state.window.cursor);
        }
        listener(event);
      },
      signal,
      timing,
      now,
    );
    return this.open.keep(ref, watch);
  }

  earlier(ref: HermesWorkRef, before: string, signal: AbortSignal): Promise<AgentWorkPage> {
    return this.history.earlier(ref, before, signal);
  }

  document(): Promise<AgentWorkDocument> {
    return Promise.reject(unsupportedWork());
  }

  file(): Promise<AgentWorkUpload> {
    return Promise.reject(unsupportedWork());
  }

  reply(input: AgentWorkReplyOf<'hermes'>, signal: AbortSignal): Promise<AgentWorkWrite<null>> {
    return this.writing(input.ref, this.replies.send(input, signal));
  }

  decide(input: AgentWorkDecisionOf<'hermes'>, signal: AbortSignal): Promise<AgentWorkWrite<null>> {
    return this.writing(input.ref, this.decisions.decide(input, signal));
  }

  stop(ref: HermesWorkRef, signal: AbortSignal): Promise<void> {
    const seen = this.open.of(ref).find(({ state }) => state.isAttached)?.state.generation ?? null;
    return this.writing(ref, this.stops.stop(ref, seen, signal));
  }

  resumeAgent(): Promise<void> {
    return Promise.reject(unsupportedWork());
  }

  targets(signal: AbortSignal): Promise<HermesWorkTarget[]> {
    return this.writer.connected(signal, readProfiles);
  }

  start(
    input: AgentWorkStartOf<'hermes'>,
    signal: AbortSignal,
  ): Promise<AgentWorkWrite<HermesWorkRef>> {
    return this.starts.start(input, signal);
  }

  resolveLink(): Promise<null> {
    return Promise.resolve(null);
  }

  private async writing<Value>(ref: HermesWorkRef, write: Promise<Value>): Promise<Value> {
    try {
      return await write;
    } catch (error) {
      if (isRefusal(error, 'session_read_only', 'cron_session_read_only')) {
        this.open.of(ref).forEach((watch) => {
          watch.markReadOnly();
        });
      }
      throw error;
    } finally {
      this.open.of(ref).forEach((watch) => {
        watch.poke();
      });
    }
  }
}
