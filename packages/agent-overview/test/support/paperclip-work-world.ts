import { fileURLToPath } from 'node:url';
import {
  type AgentWorkDetail,
  AgentWorkDetailSchema,
  type AgentWorkEvent,
  type AgentWorkRequest,
  type PaperclipConnection,
  type PaperclipWorkRef,
} from '@relay/shared/domain';
import { expect, vi } from 'vitest';
import type { AgentWorkSource } from '../../src';
import { createPaperclipWork } from '../../src/paperclip/work/create-paperclip-work';
import type { BoardIssue } from './paperclip-board/board-types';
import { PaperclipStub } from './paperclip-stub';
import { shownEvent } from './shown-event';

const PACE = { workingMs: 20, idleMs: 20, completeMs: 400, retryMs: 10, longestRetryMs: 40 };
const SLOW_PACE = {
  workingMs: 60_000,
  idleMs: 60_000,
  completeMs: 60_000,
  retryMs: 10,
  longestRetryMs: 40,
};

const PATIENCE = { timeout: 10_000, interval: 5 };

export const eventually = (check: () => void): Promise<void> => vi.waitFor(check, PATIENCE);

export const sshFile = fileURLToPath(new URL('./ssh-stub.mjs', import.meta.url));

export const refOf = ({ id, companyId }: BoardIssue): PaperclipWorkRef => ({
  source: 'paperclip',
  companyId,
  issueId: id,
});

export const textFile = (name: string, text: string) => ({
  name,
  mimeType: 'text/plain',
  bytes: new Uint8Array(Buffer.from(text)),
});

export interface WatchedWork {
  readonly requestsBefore: readonly number[];
  readonly events: AgentWorkEvent[];
  readonly details: () => AgentWorkDetail[];
  readonly stop: () => Promise<void>;
}

export class PaperclipWorkWorld {
  private readonly lifetime = new AbortController();

  private constructor(
    readonly stub: PaperclipStub,
    readonly source: AgentWorkSource<'paperclip'>,
    private readonly end: AbortController,
    private readonly reopen: () => AgentWorkSource<'paperclip'>,
  ) {}

  static async open(
    connect: (stub: PaperclipStub) => PaperclipConnection = ({ url }) => ({
      kind: 'direct',
      baseUrl: url,
    }),
    isSlow = false,
  ): Promise<PaperclipWorkWorld> {
    const stub = await new PaperclipStub().start();
    const end = new AbortController();
    const reopen = () =>
      createPaperclipWork({
        config: { connection: connect(stub), webUrl: null },
        lifetime: end.signal,
        sshFile,
        pace: isSlow ? SLOW_PACE : PACE,
      });
    return new PaperclipWorkWorld(stub, reopen(), end, reopen);
  }

  get board() {
    return this.stub.board;
  }

  get signal(): AbortSignal {
    return this.lifetime.signal;
  }

  get writes(): string[] {
    return this.stub.requests.filter((request) => !request.startsWith('GET '));
  }

  failUpload(skip: number): void {
    this.stub.tasks.loseNext({ method: 'POST', path: /attachments$/, isProcessed: false, skip });
  }

  restarted(): AgentWorkSource<'paperclip'> {
    return this.reopen();
  }

  async close(): Promise<void> {
    this.lifetime.abort();
    this.end.abort();
    await this.stub.stop();
  }

  watch(issue: BoardIssue): WatchedWork {
    const events: AgentWorkEvent[] = [];
    const requestsBefore: number[] = [];
    const controller = new AbortController();
    const watching = this.source.watch(
      refOf(issue),
      (event) => {
        events.push(shownEvent(event));
        requestsBefore.push(this.stub.requests.length);
      },
      controller.signal,
    );
    return {
      events,
      requestsBefore,
      details: () => events.flatMap((event) => (event.type === 'detail' ? [event.detail] : [])),
      stop: async () => {
        controller.abort();
        await watching;
      },
    };
  }

  async detail(issue: BoardIssue): Promise<AgentWorkDetail> {
    const watched = this.watch(issue);
    await eventually(() => {
      expect(watched.details().length).toBeGreaterThan(0);
    });
    await watched.stop();
    return AgentWorkDetailSchema.parse(watched.details()[0]);
  }

  async replyKey(issue: BoardIssue): Promise<string> {
    return (await this.detail(issue)).replyKey;
  }

  async request(issue: BoardIssue, kind: AgentWorkRequest['kind']): Promise<string> {
    const { requests } = await this.detail(issue);
    const request = requests.find((item) => item.kind === kind);
    expect(request).toBeDefined();
    return request?.id ?? '';
  }
}
