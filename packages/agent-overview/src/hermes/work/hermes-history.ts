import type { AgentWorkPage, HermesWorkRef } from '@relay/shared/domain';
import type { HermesSessionWriter } from './hermes-session-writer';
import { readTranscript } from './hermes-transcript';
import { HermesRefusal } from './hermes-work-errors';
import type { HermesTranscript } from './hermes-work-schemas';
import type { HermesWorkSocket } from './hermes-work-socket';
import { itemsOfRows } from './row-items';
import type { CommandFailures } from './command-failures';
import { toEntries } from './work-items';

const MAX_PAGES = 100;
const MAX_CURSORS = 500;

export class HermesHistory {
  private readonly cursors = new Map<string, string>();

  constructor(
    private readonly writer: HermesSessionWriter,
    private readonly commands: CommandFailures,
  ) {}

  remember(ref: HermesWorkRef, oldest: string | undefined, cursor: string | null): void {
    if (oldest === undefined || cursor === null) {
      return;
    }
    const key = this.keyOf(ref, oldest);
    this.cursors.delete(key);
    this.cursors.set(key, cursor);
    const [first] = this.cursors.keys();
    if (this.cursors.size > MAX_CURSORS && first !== undefined) {
      this.cursors.delete(first);
    }
  }

  earlier(ref: HermesWorkRef, before: string, signal: AbortSignal): Promise<AgentWorkPage> {
    return this.writer.connected(signal, async (socket) => {
      const cursor = this.cursors.get(this.keyOf(ref, before));
      if (cursor === undefined) {
        return this.walk(socket, ref, before, signal);
      }
      const page = await readTranscript(socket, ref, cursor);
      return page.reset ? this.walk(socket, ref, before, signal) : this.pageOf(ref, page, signal);
    });
  }

  private async walk(
    socket: HermesWorkSocket,
    ref: HermesWorkRef,
    before: string,
    signal: AbortSignal,
  ): Promise<AgentWorkPage> {
    let page = await readTranscript(socket, ref);
    for (let turn = 0; turn < MAX_PAGES; turn += 1) {
      const items = itemsOfRows(page.rows);
      const index = items.findIndex(({ id }) => id === before);
      if (index > 0) {
        return this.pageOf(ref, page, signal, index);
      }
      if (page.next_cursor === null) {
        break;
      }
      page = await readTranscript(socket, ref, page.next_cursor);
      if (index === 0) {
        return this.pageOf(ref, page, signal);
      }
    }
    if (page.next_cursor === null && itemsOfRows(page.rows)[0]?.id === before) {
      return { entries: [], hasEarlier: false };
    }
    throw new HermesRefusal('history_moved');
  }

  private async pageOf(
    ref: HermesWorkRef,
    page: HermesTranscript,
    signal: AbortSignal,
    end?: number,
  ): Promise<AgentWorkPage> {
    const { rows, next_cursor: cursor } = await this.commands.mark(ref, page, signal);
    const entries = toEntries(itemsOfRows(rows).slice(0, end));
    this.remember(ref, entries[0]?.id, cursor);
    return { entries, hasEarlier: cursor !== null && entries.length > 0 };
  }

  private keyOf({ profile, sessionId }: HermesWorkRef, entryId: string): string {
    return JSON.stringify([profile, sessionId, entryId]);
  }
}
