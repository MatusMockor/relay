import { Buffer } from 'node:buffer';
import type { WebSocket } from 'ws';
import {
  HermesConversationStub,
  type StubConversationInput,
  type StubPayload,
} from './hermes-conversation-stub';
import { respondToRequest } from './hermes-responses-stub';

export interface StubCall {
  readonly method: string;
  readonly params: StubPayload;
}

export type StubAnswer =
  | { readonly result: unknown }
  | { readonly error: { code: number; message: string; data?: { reason: string } } };

interface ViewerMemory {
  readonly reconnects: Set<string>;
  readonly cursors: Set<string>;
}

const PARAMS: Readonly<Record<string, readonly string[]>> = {
  'session.transcript': ['cursor', 'limit', 'order', 'inline_images'],
  'session.events.since': ['last_sequence', 'replay_epoch'],
  'session.resume': ['omit_messages'],
  'session.detach': ['subscription_id'],
  'session.interrupt': ['execution_generation', 'hold_queue'],
  'prompt.submit': ['text', 'submission_id', 'attachments'],
  'approval.respond': ['execution_generation', 'prompt_id', 'choice'],
  'clarify.respond': ['execution_generation', 'prompt_id', 'answer'],
  'image.attach_bytes': ['content_base64', 'filename'],
  'file.attach': ['name', 'data_url'],
};

export const refuse = (reason: string): StubAnswer => ({
  error: { code: 4001, message: reason, data: { reason } },
});

const statusOf = ({ prompts, isRunning }: HermesConversationStub): string => {
  if (prompts.length > 0) {
    return 'waiting';
  }
  return isRunning ? 'working' : 'idle';
};

const pathsOf = (attachments: unknown): string[] =>
  Array.isArray(attachments) ? attachments.map(({ path }: { path: string }) => path) : [];

const quoted = (path: string): string => (path.includes(' ') ? `\`${path}\`` : path);

export class HermesGatewayStub {
  readonly opens: string[] = [];
  readonly detached: string[] = [];
  readonly interrupts: StubPayload[] = [];
  readonly uploads: StubPayload[] = [];
  onUpload: () => void = () => undefined;
  private readonly conversations = new Map<string, HermesConversationStub>();
  private readonly memories = new WeakMap<WebSocket, ViewerMemory>();
  private readonly lost: string[] = [];
  private subscriptions = 0;

  add(input: StubConversationInput): HermesConversationStub {
    const conversation = new HermesConversationStub(input);
    this.conversations.set(input.id, conversation);
    return conversation;
  }

  get all(): HermesConversationStub[] {
    return [...this.conversations.values()];
  }

  loseReplyTo(method: string): void {
    this.lost.push(method);
  }

  loses(method: string): boolean {
    const index = this.lost.indexOf(method);
    if (index !== -1) {
      this.lost.splice(index, 1);
    }
    return index !== -1;
  }

  forget(client: WebSocket): void {
    this.conversations.forEach(({ viewers }) => viewers.delete(client));
  }

  activeRows(profile: string): StubPayload[] {
    return this.in(profile)
      .filter(({ isLive }) => isLive)
      .map((conversation) => ({
        ...conversation.listed(),
        status: statusOf(conversation),
      }));
  }

  storedRows(profile: string, { scope, query }: StubPayload): StubPayload[] {
    const rows = this.in(profile).filter(({ isLive }) => isLive === (scope === 'live'));
    return rows
      .filter(({ input }) => typeof query !== 'string' || input.id.includes(query))
      .map((conversation) => conversation.listed());
  }

  answer(client: WebSocket, { method, params }: StubCall): StubAnswer | null {
    if (method === 'session.create') {
      return this.create(client, params);
    }
    if (method === 'clarify.lock') {
      return respondToRequest(this.all, method, params);
    }
    const allowed = PARAMS[method];
    if (allowed === undefined) {
      return null;
    }
    const known = new Set([...allowed, 'session_id', 'profile']);
    if (Object.keys(params).some((key) => !known.has(key))) {
      return refuse('invalid_params');
    }
    const conversation = this.conversations.get(String(params.session_id));
    if (conversation === undefined) {
      return refuse('not_found');
    }
    return conversation.input.profile === params.profile
      ? this.serve(client, conversation, method, params)
      : refuse('profile_mismatch');
  }

  private serve(
    client: WebSocket,
    conversation: HermesConversationStub,
    method: string,
    params: StubPayload,
  ): StubAnswer {
    if (method === 'session.transcript') {
      return this.transcript(conversation, params);
    }
    if (method === 'session.events.since') {
      return this.since(client, conversation, params);
    }
    if (method === 'session.resume') {
      return this.resume(client, conversation);
    }
    if (!conversation.viewers.has(client)) {
      return refuse('permission_denied');
    }
    if (method === 'session.detach') {
      const detached = conversation.viewers.get(client) === params.subscription_id;
      conversation.viewers.delete(client);
      this.detached.push(conversation.input.id);
      return { result: { detached } };
    }
    if (method === 'prompt.submit') {
      return this.submit(conversation, params);
    }
    if (method === 'session.interrupt') {
      return this.interrupt(conversation, params);
    }
    if (method === 'image.attach_bytes' || method === 'file.attach') {
      return this.upload(conversation, method, params);
    }
    return respondToRequest([conversation], method, params);
  }

  private transcript(conversation: HermesConversationStub, params: StubPayload): StubAnswer {
    const end = params.cursor === undefined ? conversation.rows.length : Number(params.cursor);
    const start = Math.max(0, end - Number(params.limit));
    return {
      result: {
        session_id: conversation.input.id,
        rows: conversation.rows.slice(start, end),
        next_cursor: start === 0 ? null : String(start),
        reset: params.cursor === undefined,
      },
    };
  }

  private since(
    client: WebSocket,
    conversation: HermesConversationStub,
    params: StubPayload,
  ): StubAnswer {
    const { id } = conversation.input;
    if (!conversation.isLive) {
      return refuse('not_found');
    }
    const replay = conversation.since(params.replay_epoch, Number(params.last_sequence));
    const memory = this.memoryOf(client);
    if (!conversation.viewers.has(client)) {
      memory.reconnects.add(id);
    }
    if (replay.snapshot_required === false) {
      memory.cursors.add(id);
    }
    return { result: replay };
  }

  private resume(client: WebSocket, conversation: HermesConversationStub): StubAnswer {
    const { id } = conversation.input;
    const memory = this.memoryOf(client);
    const isQuiet = memory.reconnects.delete(id) && memory.cursors.delete(id);
    this.opens.push(`${isQuiet ? 'quiet' : 'full'} ${id}`);
    conversation.isLive = true;
    this.subscriptions += 1;
    conversation.viewers.set(client, `subscription-${String(this.subscriptions)}`);
    return { result: conversation.snapshot(client) };
  }

  private create(client: WebSocket, { profile, request_id, source }: StubPayload): StubAnswer {
    const id = `local-${String(request_id)}`;
    const known = this.conversations.get(id);
    const conversation =
      known ?? this.add({ id, profile: String(profile), source: String(source), isLive: true });
    return this.resume(client, conversation);
  }

  private submit(conversation: HermesConversationStub, params: StubPayload): StubAnswer {
    if (conversation.input.isReadOnly === true) {
      return refuse('session_read_only');
    }
    const key = String(params.submission_id);
    const payload = JSON.stringify([params.text, params.attachments]);
    const known = conversation.submitted.get(key);
    if (known !== undefined) {
      return known.payload === payload ? { result: known.receipt } : refuse('admission_conflict');
    }
    const admission = `admission-${String(conversation.submitted.size + 1)}`;
    const receipt = { admission_id: admission, status: 'queued', outcome: null };
    conversation.submitted.set(key, { payload, receipt });
    conversation.images.set(key, pathsOf(params.attachments));
    conversation.pending.push({ ...receipt, input_id: key, text: String(params.text) });
    conversation.isHeld = false;
    conversation.inform();
    return { result: receipt };
  }

  private interrupt(conversation: HermesConversationStub, params: StubPayload): StubAnswer {
    if (params.execution_generation !== conversation.generation) {
      return refuse('stale_generation');
    }
    this.interrupts.push(params);
    conversation.isHeld = params.hold_queue === true;
    conversation.interrupt();
    return { result: {} };
  }

  private upload(
    conversation: HermesConversationStub,
    method: string,
    params: StubPayload,
  ): StubAnswer {
    this.uploads.push({ method, ...params });
    this.onUpload();
    if (method === 'image.attach_bytes') {
      const name = `upload_${String(this.uploads.length).padStart(8, '0')}.png`;
      const path = `/data/hermes/cache/images/${name}`;
      return { result: { attached: true, path, mime: 'image/png', name } };
    }
    const path = `/data/hermes/attachments/${String(params.name)}`;
    const reference = `@file:${quoted(path)}`;
    const content = String(params.data_url).split(',').at(-1) ?? '';
    conversation.stagedFiles.set(reference, Buffer.from(content, 'base64').toString('utf8'));
    return { result: { attached: true, path, ref_text: reference, uploaded: true } };
  }

  private in(profile: string): HermesConversationStub[] {
    return this.all.filter(({ input }) => input.profile === profile);
  }

  private memoryOf(client: WebSocket): ViewerMemory {
    const known = this.memories.get(client);
    const memory = known ?? { reconnects: new Set<string>(), cursors: new Set<string>() };
    this.memories.set(client, memory);
    return memory;
  }
}
