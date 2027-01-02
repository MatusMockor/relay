import type { HermesWorkRef } from '@relay/shared/domain';
import type { StoredMessage, StoredMessages } from './hermes-stored-messages';
import type { HermesRow, HermesTranscript } from './hermes-work-schemas';
import { isCommand, isFailedCommand } from './command-failure';

const TIMEOUT_MS = 3_000;
const MAX_PAGES = 25;
const MAX_VERDICTS = 2_000;

type Call = Pick<StoredMessage, 'tool_call_id' | 'timestamp'>;

const keyOf = ({ profile, sessionId }: HermesWorkRef, call: Call): string =>
  JSON.stringify([profile, sessionId, call.tool_call_id, call.timestamp]);

const hasFailed = ({ tool_name: name, effect_disposition: effect, content }: StoredMessage) =>
  effect === 'none' || isFailedCommand(name, content);

const lacksResult = ({ role, name, tool_call_id: id, content }: HermesRow): boolean =>
  role === 'tool' && isCommand(name) && Boolean(id) && (content ?? null) === null;

export class CommandFailures {
  private readonly verdicts = new Map<string, boolean>();

  constructor(
    private readonly messages: StoredMessages,
    private readonly lifetime: AbortSignal,
  ) {}

  async mark(
    ref: HermesWorkRef,
    page: HermesTranscript,
    signal: AbortSignal,
  ): Promise<HermesTranscript> {
    const keys = page.rows.filter(lacksResult).map((row) => keyOf(ref, row));
    const unknown = new Set(keys.filter((key) => !this.verdicts.has(key)));
    if (unknown.size > 0) {
      const limit = AbortSignal.any([signal, this.lifetime, AbortSignal.timeout(TIMEOUT_MS)]);
      await this.learn(ref, unknown, limit).catch(() => undefined);
    }
    const isFailed = (row: HermesRow) =>
      lacksResult(row) && this.verdicts.get(keyOf(ref, row)) === true;
    return {
      ...page,
      rows: page.rows.map((row) => (isFailed(row) ? { ...row, has_failed: true } : row)),
    };
  }

  private async learn(
    ref: HermesWorkRef,
    unknown: Set<string>,
    signal: AbortSignal,
  ): Promise<void> {
    let cursor: string | null = null;
    for (let turn = 0; turn < MAX_PAGES; turn += 1) {
      const { messages, pagination } = await this.messages.page(ref, cursor, signal);
      messages.forEach((message) => {
        const key = keyOf(ref, message);
        if (message.role === 'tool' && unknown.delete(key)) {
          this.remember(key, hasFailed(message));
        }
      });
      cursor = pagination.next_cursor ?? null;
      if (unknown.size === 0 || cursor === null) {
        break;
      }
    }
    unknown.forEach((key) => {
      this.remember(key, false);
    });
  }

  private remember(key: string, verdict: boolean): void {
    this.verdicts.set(key, verdict);
    const [oldest] = this.verdicts.keys();
    if (this.verdicts.size > MAX_VERDICTS && oldest !== undefined) {
      this.verdicts.delete(oldest);
    }
  }
}
