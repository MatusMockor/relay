import type { AgentWorkDetail, AgentWorkEvent, HermesWorkRef } from '@relay/shared/domain';
import { AgentWorkEventSchema, withAgentWorkEntry } from '@relay/shared/domain';
import { expect, vi } from 'vitest';
import {
  createHermesWork,
  HermesSession,
  NodeHttpTransport,
  type SourceWorkEvent,
} from '../../src';
import { hermesCredentials } from './hermes-source';
import type { HermesConversationStub } from './hermes-conversation-stub';
import type { HermesStub } from './hermes-stub';
import { shownEvent } from './shown-event';

const TIMING = { followMs: 20, idleMs: 60, attachedMs: 60, retryMs: [20] };

export const hermesRef = (sessionId: string, profile = 'work'): HermesWorkRef => ({
  source: 'hermes',
  profile,
  sessionId,
});

export class WatchedConversation {
  readonly events: AgentWorkEvent[] = [];
  detail: AgentWorkDetail | null = null;
  finished: Promise<void> = Promise.resolve();
  private readonly controller = new AbortController();

  get signal(): AbortSignal {
    return this.controller.signal;
  }

  get texts(): string[] {
    return (this.detail?.entries ?? []).map((entry) =>
      entry.kind === 'message' ? `${entry.author.name}: ${entry.markdown}` : '',
    );
  }

  get feed(): string[] {
    return (this.detail?.entries ?? []).map((entry) => {
      if (entry.kind === 'message') {
        return `${entry.author.name}: ${entry.markdown}`;
      }
      return entry.kind === 'step' ? `[${entry.label}]` : '';
    });
  }

  get files(): string[][] {
    return (this.detail?.entries ?? []).flatMap((entry) =>
      entry.kind === 'message' ? [entry.files.map(({ name }) => name)] : [],
    );
  }

  get steps(): string[] {
    return (this.detail?.entries ?? []).flatMap((entry) =>
      entry.kind === 'step' ? [`${entry.state} ${entry.detail ?? ''}`] : [],
    );
  }

  receive(received: SourceWorkEvent): void {
    const event = shownEvent(received);
    expect(AgentWorkEventSchema.safeParse(event).error).toBeUndefined();
    this.events.push(event);
    if (event.type === 'detail') {
      this.detail = event.detail;
    }
    if (event.type === 'entry' && this.detail !== null) {
      const entries = withAgentWorkEntry(this.detail.entries, event.entry);
      this.detail = { ...this.detail, entries };
    }
  }

  async until(check: (detail: AgentWorkDetail) => void): Promise<void> {
    await vi.waitFor(
      () => {
        expect(this.detail).not.toBeNull();
        check(this.detail as AgentWorkDetail);
      },
      { timeout: 4_000, interval: 10 },
    );
  }

  async leave(): Promise<void> {
    this.controller.abort();
    await this.finished;
  }
}

export const hermesWork = (
  stub: HermesStub,
  lifetime = new AbortController().signal,
  now = () => new Date(),
) =>
  createHermesWork({
    config: { baseUrl: stub.url, signInProvider: 'sample' },
    transport: new NodeHttpTransport(),
    session: new HermesSession(hermesCredentials({ baseUrl: stub.url })),
    lifetime,
    now,
    timing: TIMING,
  });

export const takePart = async (
  work: ReturnType<typeof hermesWork>,
  conversation: HermesConversationStub,
): Promise<void> => {
  const { id, profile } = conversation.input;
  const late = { ref: hermesRef(id, profile), stopKey: 'earlier' };
  await work.stop(late, new AbortController().signal).catch(() => undefined);
  await expect.poll(() => conversation.viewers.size).toBe(1);
};

export const watchConversation = (
  work: ReturnType<typeof hermesWork>,
  ref: HermesWorkRef,
): WatchedConversation => {
  const watched = new WatchedConversation();
  watched.finished = work.watch(
    ref,
    (event) => {
      watched.receive(event);
    },
    watched.signal,
  );
  return watched;
};
