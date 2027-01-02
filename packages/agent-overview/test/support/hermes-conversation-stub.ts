import type { WebSocket } from 'ws';

export type StubRow = Record<string, unknown> & { readonly role: string };
export type StubPayload = Record<string, unknown>;

interface StubPending extends StubPayload {
  readonly admission_id: string;
  readonly input_id: string;
  readonly text: string;
  status: string;
}

export interface StubConversationInput {
  readonly id: string;
  readonly profile: string;
  readonly title?: string;
  readonly source?: string;
  readonly isLive?: boolean;
  readonly isReadOnly?: boolean;
  readonly rows?: readonly StubRow[];
}

export const STARTED_AT = Date.parse('2026-01-02T07:00:00.000Z') / 1000;

export class HermesConversationStub {
  readonly rows: StubRow[];
  readonly pending: StubPending[] = [];
  readonly prompts: StubPayload[] = [];
  readonly asks: StubPayload[] = [];
  readonly answers: StubPayload[] = [];
  readonly viewers = new Map<WebSocket, string>();
  readonly submitted = new Map<string, { payload: string; receipt: StubPayload }>();
  readonly stagedFiles = new Map<string, string>();
  readonly images = new Map<string, readonly string[]>();
  readonly results = new Map<string, string>();
  readonly skipped = new Set<string>();
  isLive: boolean;
  isRunning = false;
  isHeld = false;
  generation = 1;
  epoch = 'epoch-1';
  sequence = 0;
  ring: StubPayload[] = [];
  private evicted = 0;
  private turns = 0;
  private nextRow = 1;
  private place = { segment: 0, offset: 0 };
  private kept = '';

  constructor(readonly input: StubConversationInput) {
    this.isLive = input.isLive ?? false;
    this.rows = (input.rows ?? []).map((row) => this.stored(row));
  }

  get turnId(): string {
    return `turn-${String(this.turns)}`;
  }

  add(row: StubRow): StubRow {
    const stored = this.stored(row);
    this.rows.push(stored);
    return stored;
  }

  emit(type: string, payload: StubPayload = {}): void {
    this.sequence += 1;
    const params = {
      type,
      session_id: this.input.id,
      payload,
      replay_epoch: this.epoch,
      seq: this.sequence,
      execution_generation: this.generation,
    };
    this.ring.push(params);
    this.broadcast({ jsonrpc: '2.0', method: 'event', params });
  }

  broadcast(frame: unknown): void {
    this.viewers.forEach((_subscription, client) => {
      client.send(JSON.stringify(frame));
    });
  }

  evict(): void {
    this.ring = [];
    this.evicted = this.sequence;
  }

  restart(): void {
    this.epoch = 'epoch-2';
    this.sequence = 0;
    this.evicted = 0;
    this.ring = [];
  }

  since(epoch: unknown, sequence: number): StubPayload {
    const missing = epoch !== this.epoch || sequence > this.sequence || sequence < this.evicted;
    const events = missing ? [] : this.ring.filter(({ seq }) => Number(seq) > sequence);
    return {
      events,
      latest_seq: this.sequence,
      last_sequence: this.sequence,
      epoch: this.epoch,
      replay_epoch: this.epoch,
      truncated: missing,
      snapshot_required: missing,
      count: events.length,
      open_requests: this.asks,
    };
  }

  startTurn(batch = 1): void {
    this.turns += 1;
    this.generation += 1;
    this.isRunning = true;
    this.place = { segment: 0, offset: 0 };
    this.kept = '';
    const taken = this.pending.filter(({ status }) => status === 'queued').slice(0, batch);
    const ids = taken.map((input) => input.input_id);
    taken.forEach((input) => {
      input.status = 'started';
    });
    if (taken.length > 0) {
      this.add({
        role: 'user',
        text: taken.map((input) => this.expanded(input)).join('\n\n'),
        display_metadata: { submission_id: ids[0], submission_ids: ids },
      });
    }
    this.emit('message.start', { turn_id: this.turnId });
    this.emit('thinking.delta', { text: '( ͡° ͜ʖ ͡°) reasoning...' });
    this.inform();
  }

  write(text: string): void {
    const { segment, offset } = this.place;
    this.place = { segment, offset: offset + text.length };
    this.kept += this.viewers.size === 0 ? '' : text;
    this.emit('message.delta', { text, turn_id: this.turnId, segment, offset });
  }

  seal(text: string): void {
    const { segment } = this.place;
    this.place = { segment: segment + 1, offset: 0 };
    this.kept = '';
    this.add({ role: 'assistant', text });
    const sealed = { text, already_streamed: true, turn_id: this.turnId, segment };
    this.emit('message.interim', sealed);
  }

  useTool(id: string, name: string, context: string): void {
    this.emit('tool.start', { tool_id: id, name, context, args: {} });
  }

  finishTool(
    id: string,
    name: string,
    context: string,
    isError = false,
    result: unknown = 'ok',
  ): void {
    this.storeTool(id, name, context, result);
    this.emit('tool.complete', { tool_id: id, name, context, is_error: isError, result });
  }

  storeTool(id: string, name: string, context: string, result: unknown): void {
    this.add({ role: 'tool', tool_call_id: id, name, context });
    this.results.set(id, typeof result === 'string' ? result : JSON.stringify(result));
  }

  finishTurn(text: string, status = 'complete'): void {
    this.isRunning = false;
    const isStopped = status === 'interrupted';
    if (text !== '') {
      const mark = isStopped ? { display_metadata: { interrupted: true } } : {};
      this.add({ role: 'assistant', text, ...mark });
    }
    this.pending.splice(
      0,
      this.pending.length,
      ...this.pending.filter((input) => input.status !== 'started'),
    );
    const outcome = isStopped ? 'cancelled' : 'completed';
    this.emit('message.complete', { text, status, outcome, turn_id: this.turnId });
    this.inform();
  }

  interrupt(): void {
    this.finishTurn(this.kept.trim(), 'interrupted');
  }

  inform(): void {
    this.emit('session.info', {
      pending: this.pending,
      queue_held: this.isHeld,
      running: this.isRunning,
      execution_generation: this.generation,
    });
  }

  ask(prompt: StubPayload): void {
    const asked = { execution_generation: this.generation, ...prompt };
    this.prompts.push(asked);
    this.emit(`${String(prompt.kind)}.request`, asked);
  }

  settle(promptId: string): boolean {
    const index = this.prompts.findIndex(({ prompt_id }) => prompt_id === promptId);
    const [prompt] = index === -1 ? [] : this.prompts.splice(index, 1);
    if (prompt === undefined) {
      return false;
    }
    this.emit(`${String(prompt.kind)}.settled`, { prompt_id: promptId });
    return true;
  }

  queue(key: string, text: string): void {
    const admission = `admission-${key}`;
    this.pending.push({ admission_id: admission, input_id: key, text, status: 'queued' });
  }

  hold(): void {
    this.isHeld = true;
    this.inform();
  }

  call(id: string, method: string, params: StubPayload = {}): void {
    const asked = { id, method, params: { session_id: this.input.id, ...params } };
    this.asks.push(asked);
    this.broadcast({ jsonrpc: '2.0', ...asked });
  }

  withdraw(id: string, reason = 'timeout'): void {
    const index = this.asks.findIndex((ask) => ask.id === id);
    const [ask] = index === -1 ? [] : this.asks.splice(index, 1);
    this.emit('request.cancel', { id, method: ask?.method, reason });
  }

  snapshot(client: WebSocket): StubPayload {
    return {
      session_id: this.input.id,
      stored_session_id: this.input.id,
      messages: [],
      messages_omitted: true,
      message_count: this.rows.length,
      running: this.isRunning,
      authority_epoch: 1,
      replay_epoch: this.epoch,
      last_sequence: this.sequence,
      subscription_id: this.viewers.get(client),
      revision: 1,
      execution_generation: this.generation,
      pending: this.pending,
      queue_held: this.isHeld,
      prompts: this.prompts,
      open_requests: this.asks,
      info: { title: this.input.title ?? null, source: this.input.source ?? 'tui' },
    };
  }

  listed(): StubPayload {
    const last = this.rows.at(-1)?.timestamp ?? STARTED_AT;
    return {
      id: this.input.id,
      session_id: this.input.id,
      title: this.input.title ?? '',
      source: this.input.source ?? 'tui',
      started_at: STARTED_AT,
      last_active_at: last,
      message_count: this.rows.length,
      running: this.isRunning,
    };
  }

  private expanded({ text, input_id: key }: StubPending): string {
    const blocks = [...this.stagedFiles]
      .filter(([reference]) => text.includes(reference))
      .map(([reference, content]) => `📄 ${reference} (3 tokens)\n\`\`\`\n${content}\n\`\`\``);
    const context = blocks.length === 0 ? [] : ['', '--- Attached Context ---', '', ...blocks];
    const images = (this.images.get(key) ?? []).map((path) => `@image:${path}`);
    return [text, ...context, ...images].filter((line, at) => at > 0 || line !== '').join('\n');
  }

  private stored(row: StubRow): StubRow {
    const id = this.nextRow;
    this.nextRow += 1;
    const place = row.role === 'tool' ? {} : { row_id: id };
    return { row_kind: 'message', timestamp: STARTED_AT + id, ...place, ...row };
  }
}
