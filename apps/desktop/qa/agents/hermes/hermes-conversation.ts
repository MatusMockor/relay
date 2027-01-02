import { randomUUID } from 'node:crypto';

const EPOCH_LIMIT = 5_000;
const FAILURE = 'Model neodpovedal včas.';
const CHOICES = ['once', 'deny', 'session', 'always'];

type Payload = Readonly<Record<string, unknown>>;
type Listener = (params: Payload) => void;

export interface HermesAdmission {
  readonly admission_id: string;
  readonly input_id: string;
  readonly text: string;
  status: 'queued' | 'started';
}

export interface HermesPromptState {
  readonly kind: 'approval' | 'clarify';
  readonly prompt_id: string;
  readonly execution_generation: number;
  readonly [field: string]: unknown;
}

export interface ConversationSeed {
  readonly id?: string;
  readonly profile: string;
  readonly title: string;
  readonly startedAt: number;
  readonly isLive?: boolean;
  readonly requestId?: string;
}

export type HermesEnding = 'complete' | 'interrupted' | 'error';

const OUTCOMES: Readonly<Record<HermesEnding, string>> = {
  complete: 'completed',
  interrupted: 'cancelled',
  error: 'failed',
};

const nowSeconds = (): number => Date.now() / 1_000;

export class HermesConversation {
  readonly id: string;
  readonly profile: string;
  readonly startedAt: number;
  readonly requestId: string | null;
  readonly epoch = randomUUID();
  readonly rows: Payload[] = [];
  readonly admissions: HermesAdmission[] = [];
  readonly answers: Payload[] = [];
  title: string;
  isLive: boolean;
  isRunning = false;
  generation = 0;
  lastActiveAt: number;
  prompts: HermesPromptState[] = [];
  private readonly events: Payload[] = [];
  private readonly listeners = new Map<string, Listener>();
  private turnId = '';
  private segment = 0;
  private written = '';

  constructor(seed: ConversationSeed) {
    this.id = seed.id ?? `local-${randomUUID()}`;
    this.profile = seed.profile;
    this.title = seed.title;
    this.startedAt = seed.startedAt;
    this.lastActiveAt = seed.startedAt;
    this.isLive = seed.isLive ?? true;
    this.requestId = seed.requestId ?? null;
  }

  get sequence(): number {
    return this.events.length;
  }

  get status(): string {
    if (this.prompts.length > 0) {
      return 'waiting';
    }
    return this.isRunning ? 'working' : 'idle';
  }

  get pending(): HermesAdmission[] {
    return this.admissions.filter(({ input_id }) => this.waiting.has(input_id));
  }

  get viewers(): number {
    return this.listeners.size;
  }

  private readonly waiting = new Set<string>();

  say(role: 'user' | 'assistant', text: string, metadata: Payload = {}): void {
    this.rows.push({
      row_kind: 'message',
      role,
      text,
      timestamp: nowSeconds(),
      row_id: this.rows.length + 1,
      display_metadata: metadata,
    });
    this.lastActiveAt = nowSeconds();
  }

  follow(subscription: string, listener: Listener): void {
    this.listeners.set(subscription, listener);
  }

  leave(subscription: string): boolean {
    return this.listeners.delete(subscription);
  }

  since(sequence: number): readonly Payload[] {
    return this.events.slice(sequence).slice(-EPOCH_LIMIT);
  }

  submit(inputId: string, text: string): HermesAdmission {
    const admission: HermesAdmission = {
      admission_id: randomUUID(),
      input_id: inputId,
      text,
      status: 'queued',
    };
    this.admissions.push(admission);
    this.waiting.add(inputId);
    this.inform();
    this.startNext();
    return admission;
  }

  writes(text: string): void {
    this.emit('message.delta', {
      text,
      turn_id: this.turnId,
      segment: this.segment,
      offset: this.written.length,
    });
    this.written += text;
  }

  get lastReply(): string | null {
    const reply = this.rows.findLast(
      ({ role, display_kind: kind }) => role === 'assistant' && kind === undefined,
    );
    return typeof reply?.text === 'string' ? reply.text.slice(0, 120) : null;
  }

  usesTool(name: string, context: string, result = '{}'): void {
    this.seal();
    const call = { tool_id: randomUUID(), name, context };
    this.emit('tool.start', call);
    this.emit('tool.complete', { ...call, is_error: false, result });
    this.rows.push({
      row_kind: 'message',
      role: 'tool',
      name,
      context,
      result,
      tool_call_id: call.tool_id,
      timestamp: nowSeconds(),
    });
  }

  asksPermission(command: string, description: string): void {
    this.ask('approval', { command, description, choices: CHOICES, timeout_s: 300 });
  }

  asksQuestion(question: string, choices: readonly string[]): void {
    this.ask('clarify', { question, choices, multi_select: false, timeout_s: 90 });
  }

  settle(promptId: string, answer: Payload): boolean {
    const prompt = this.prompts.find(({ prompt_id }) => prompt_id === promptId);
    if (prompt === undefined) {
      return false;
    }
    this.prompts = this.prompts.filter((open) => open !== prompt);
    this.answers.push(answer);
    this.emit(`${prompt.kind}.settled`, { prompt_id: promptId });
    return true;
  }

  completes(status: HermesEnding = 'complete'): void {
    const text = this.written;
    this.seal();
    if (status === 'error') {
      this.noteFailure();
    }
    this.isRunning = false;
    this.prompts = [];
    this.admissions
      .filter((admission) => admission.status === 'started')
      .forEach(({ input_id }) => this.waiting.delete(input_id));
    this.emit('message.complete', { text, status, outcome: OUTCOMES[status] });
    this.inform();
    this.startNext();
  }

  private noteFailure(): void {
    this.rows.push({
      row_kind: 'message',
      role: 'assistant',
      text: FAILURE,
      display_kind: 'failed_turn',
      display_metadata: { error: FAILURE },
      timestamp: nowSeconds(),
      row_id: this.rows.length + 1,
    });
    this.lastActiveAt = nowSeconds();
  }

  private startNext(): void {
    const next = this.pending.find(({ status }) => status === 'queued');
    if (this.isRunning || next === undefined) {
      return;
    }
    next.status = 'started';
    this.isRunning = true;
    this.generation += 1;
    this.turnId = randomUUID();
    this.segment = 0;
    this.written = '';
    this.say('user', next.text, { submission_id: next.input_id });
    this.emit('message.start', { turn_id: this.turnId });
    this.inform();
  }

  private ask(kind: HermesPromptState['kind'], fields: Payload): void {
    this.seal();
    const prompt = {
      kind,
      prompt_id: randomUUID(),
      execution_generation: this.generation,
      ...fields,
    };
    this.prompts.push(prompt);
    this.emit(`${kind}.request`, prompt);
  }

  private seal(): void {
    if (this.written === '') {
      return;
    }
    this.emit('message.interim', {
      text: this.written,
      already_streamed: true,
      turn_id: this.turnId,
      segment: this.segment,
    });
    this.say('assistant', this.written);
    this.segment += 1;
    this.written = '';
  }

  private inform(): void {
    this.emit('session.info', {
      stored_session_id: this.id,
      pending: this.pending,
      queue_held: false,
      running: this.isRunning,
      title: this.title,
    });
  }

  private emit(type: string, payload: Payload): void {
    const params = {
      type,
      session_id: this.id,
      payload,
      execution_generation: this.generation,
      replay_epoch: this.epoch,
      seq: this.sequence + 1,
    };
    this.events.push(params);
    this.listeners.forEach((listener) => {
      listener(params);
    });
  }
}
