import type {
  AgentWorkDocument,
  AgentWorkPage,
  AgentWorkSearch,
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
  AgentWorkStopOf,
} from '../../work/agent-work-source';
import { ConversationWatch, type WatchTiming } from './conversation-watch';
import type { HermesConnector } from './hermes-connector';
import { HermesDecisions } from './hermes-decisions';
import { HermesHistory } from './hermes-history';
import { readProfiles } from './hermes-profiles';
import { HermesReplies } from './hermes-replies';
import { HermesSearch } from './hermes-search';
import { HermesSessionWriter } from './hermes-session-writer';
import { HermesStarts } from './hermes-starts';
import type { StoredTurns } from './hermes-stored-messages';
import { HermesStops } from './hermes-stops';
import { isRefusal } from './hermes-work-errors';
import { OpenConversations } from './open-conversations';
import { OwnerActs } from './owner-acts';
import type { CommandFailures } from './command-failures';

export interface HermesAgentWorkOptions {
  readonly connector: HermesConnector;
  readonly timing: WatchTiming;
  readonly now: () => Date;
  readonly commands: CommandFailures;
  readonly turns: StoredTurns;
}

export class HermesAgentWork implements AgentWorkSource<'hermes'> {
  readonly kind = 'hermes';
  private readonly open = new OpenConversations();
  private readonly acts = new OwnerActs();
  private readonly writer: HermesSessionWriter;
  private readonly history: HermesHistory;
  private readonly replies: HermesReplies;
  private readonly decisions: HermesDecisions;
  private readonly stops: HermesStops;
  private readonly starts: HermesStarts;
  private readonly finder: HermesSearch;

  constructor(private readonly options: HermesAgentWorkOptions) {
    this.writer = new HermesSessionWriter(options.connector);
    this.history = new HermesHistory(this.writer, options.commands);
    this.replies = new HermesReplies(this.writer);
    this.decisions = new HermesDecisions(this.writer);
    this.stops = new HermesStops(this.writer);
    this.starts = new HermesStarts(this.writer);
    this.finder = new HermesSearch(this.writer);
  }

  watch(ref: HermesWorkRef, listener: AgentWorkListener, signal: AbortSignal): Promise<void> {
    const { connector, timing } = this.options;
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
      this.options,
    );
    if (this.acts.take(ref)) {
      watch.engage();
    }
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

  stop(input: AgentWorkStopOf<'hermes'>, signal: AbortSignal): Promise<void> {
    return this.writing(input.ref, this.stops.stop(input, signal));
  }

  resumeAgent(): Promise<void> {
    return Promise.reject(unsupportedWork());
  }

  retry(): Promise<AgentWorkWrite<null>> {
    return Promise.reject(unsupportedWork());
  }

  search(query: string, signal: AbortSignal): Promise<AgentWorkSearch> {
    return this.finder.search(query, signal);
  }

  targets(signal: AbortSignal): Promise<HermesWorkTarget[]> {
    return this.writer.connected(signal, readProfiles);
  }

  async start(
    input: AgentWorkStartOf<'hermes'>,
    signal: AbortSignal,
  ): Promise<AgentWorkWrite<HermesWorkRef>> {
    const started = await this.starts.start(input, signal);
    if (started.status === 'done') {
      this.acts.note(started.value);
    }
    return started;
  }

  resolveLink(): Promise<null> {
    return Promise.resolve(null);
  }

  private async writing<Value>(ref: HermesWorkRef, write: Promise<Value>): Promise<Value> {
    this.open.of(ref).forEach((watch) => {
      watch.engage();
    });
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
