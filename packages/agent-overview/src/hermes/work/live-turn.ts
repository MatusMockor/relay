import { z } from 'zod';
import type { HermesEvent } from './hermes-work-frames';
import { isFailedCall } from './tool-failures';
import { toolItemId, type ToolItem, type WorkItem } from './work-items';

const TextSchema = z.string().nullish();
const PlaceSchema = z.object({
  text: TextSchema,
  turn_id: TextSchema,
  segment: z.number().nullish(),
  offset: z.number().nullish(),
  already_streamed: z.boolean().nullish(),
});
const ToolSchema = z.object({
  tool_id: TextSchema,
  name: z.string(),
  context: TextSchema,
  args: z.object({ path: TextSchema }).nullish().catch(null),
  is_error: z.boolean().nullish(),
  result: z.unknown(),
});
const CompleteSchema = z.object({
  text: z.string().nullish().catch(null),
  status: TextSchema,
  response_previewed: z.boolean().nullish(),
  response_reused: z.boolean().nullish(),
  unsaved: TextSchema,
});

const LONG_TURN = 80;
const NOTHING: readonly string[] = [];

interface TextPart {
  readonly kind: 'text';
  readonly id: string;
  readonly segment: number;
  readonly at: string;
  text: string;
  isOpen: boolean;
  isPartial: boolean;
}

interface ToolPart {
  readonly kind: 'tool';
  item: ToolItem;
}

export type TurnOutcome = 'complete' | 'interrupted' | 'error';

export class LiveTurn {
  outcome: TurnOutcome | null = null;
  isSaved = true;
  private turnId = '';
  private parts: (TextPart | ToolPart)[] = [];
  private consumed = new Map<number, number>();
  private limit = LONG_TURN;
  private tools = 0;

  get isEmpty(): boolean {
    return this.parts.length === 0;
  }

  get isLong(): boolean {
    return this.parts.length >= this.limit;
  }

  release(stored: readonly WorkItem[]): void {
    const ids = new Set(stored.map(({ id }) => id));
    const isRunning = (part: TextPart | ToolPart) =>
      part.kind === 'tool' && part.item.state === 'running';
    const running = this.parts.findIndex(isRunning);
    const settled = running === -1 ? this.parts : this.parts.slice(0, running);
    const last = settled.findLastIndex((part) => part.kind === 'tool' && ids.has(part.item.id));
    this.parts = this.parts.slice(last + 1);
    this.limit = this.parts.length + LONG_TURN;
  }

  clear(): void {
    this.parts = [];
    this.limit = LONG_TURN;
    this.consumed.clear();
  }

  begin(turnId: string): void {
    if (turnId !== '' && turnId === this.turnId) {
      return;
    }
    this.clear();
    this.turnId = turnId;
    this.outcome = null;
    this.isSaved = true;
  }

  apply({ type, payload }: HermesEvent, at: string): void {
    const turnId = PlaceSchema.safeParse(payload).data?.turn_id ?? '';
    if (type === 'message.start') {
      this.begin(turnId);
      return;
    }
    if (type !== 'message.complete' && this.isOver(turnId)) {
      return;
    }
    if (type === 'message.delta') {
      this.delta(payload, at);
      return;
    }
    if (type === 'message.interim') {
      this.seal(payload, at);
      return;
    }
    if (type === 'tool.start' || type === 'tool.complete') {
      this.tool(payload, at, type === 'tool.complete');
      return;
    }
    if (type === 'message.complete') {
      this.complete(payload, at);
    }
  }

  items(): WorkItem[] {
    return this.parts.flatMap((part): WorkItem[] => {
      if (part.kind === 'tool') {
        return [part.item];
      }
      const text = part.isPartial ? `… ${part.text}` : part.text;
      return text.trim() === ''
        ? []
        : [
            {
              kind: 'message',
              id: part.id,
              author: 'agent',
              at: part.at,
              text,
              files: NOTHING,
              keys: NOTHING,
              streaming: part.isOpen,
            },
          ];
    });
  }

  private isOver(turnId: string): boolean {
    return this.outcome !== null && (turnId === '' || turnId === this.turnId);
  }

  private delta(payload: HermesEvent['payload'], at: string): void {
    const { data } = PlaceSchema.safeParse(payload);
    if (data === undefined) {
      return;
    }
    this.follow(data.turn_id);
    if (data.text === null || data.text === undefined) {
      this.closeText();
      return;
    }
    const segment = data.segment ?? 0;
    const end = this.consumed.get(segment) ?? 0;
    const offset = data.offset ?? end;
    const fresh = data.text.slice(Math.max(0, end - offset));
    if (fresh === '') {
      return;
    }
    const part = this.openPart(segment, Math.max(end, offset), at);
    part.isPartial ||= offset > end;
    part.text += fresh;
    this.consumed.set(segment, offset + data.text.length);
  }

  private seal(payload: HermesEvent['payload'], at: string): void {
    const { data } = PlaceSchema.safeParse(payload);
    if (data === undefined) {
      return;
    }
    this.follow(data.turn_id);
    const segment = data.segment ?? 0;
    const text = data.text ?? '';
    const known = this.parts.filter((part) => part.kind === 'text' && part.segment === segment);
    const [only] = known;
    if (known.length === 0 && text !== '') {
      this.openPart(segment, 0, at).text = text;
      this.consumed.set(segment, text.length);
    }
    if (known.length === 1 && only?.kind === 'text' && only.isPartial && text !== '') {
      only.text = text;
      only.isPartial = false;
    }
    this.closeText();
  }

  private tool(payload: HermesEvent['payload'], at: string, isComplete: boolean): void {
    const { data } = ToolSchema.safeParse(payload);
    if (data === undefined) {
      return;
    }
    this.closeText();
    const named = data.tool_id ? toolItemId(data.tool_id) : null;
    const known = this.parts.findLast(
      (part) => part.kind === 'tool' && this.isCall(part.item, named, data.name, isComplete),
    );
    const id = named ?? toolItemId(`${this.turnId}-${data.name}-${String(this.tools)}`);
    const finished = isFailedCall(data) ? 'failed' : 'done';
    const state = isComplete ? finished : 'running';
    if (known?.kind === 'tool') {
      known.item = isComplete ? { ...known.item, state } : known.item;
      return;
    }
    const context = data.context?.trim() ?? '';
    const path = data.args?.path?.trim() || null;
    this.tools += 1;
    this.parts.push({
      kind: 'tool',
      item: { kind: 'tool', id, at, name: data.name, context, path, state },
    });
  }

  private isCall(item: ToolItem, id: string | null, name: string, isComplete: boolean): boolean {
    return id === null
      ? isComplete && item.name === name && item.state === 'running'
      : item.id === id;
  }

  private complete(payload: HermesEvent['payload'], at: string): void {
    const { data } = CompleteSchema.safeParse(payload);
    this.closeText();
    this.parts.forEach((part) => {
      if (part.kind === 'tool' && part.item.state === 'running') {
        part.item = { ...part.item, state: 'done' };
      }
    });
    const status = data?.status ?? 'complete';
    this.outcome = status === 'interrupted' || status === 'error' ? status : 'complete';
    this.isSaved = !data?.unsaved;
    const text = data?.text ?? '';
    const isRepeated = data?.response_previewed === true || data?.response_reused === true;
    if (this.outcome === 'complete' && text !== '' && !isRepeated && !this.endsWithText()) {
      const part = this.openPart(Number.MAX_SAFE_INTEGER, 0, at);
      part.text = text;
      part.isOpen = false;
    }
  }

  private endsWithText(): boolean {
    return this.parts.at(-1)?.kind === 'text';
  }

  private follow(turnId: string | null | undefined): void {
    if (turnId && turnId !== this.turnId) {
      const isUnnamed = this.turnId === '' && this.outcome === null;
      if (isUnnamed) {
        this.turnId = turnId;
        return;
      }
      this.begin(turnId);
    }
  }

  private openPart(segment: number, start: number, at: string): TextPart {
    const last = this.parts.at(-1);
    if (last?.kind === 'text' && last.isOpen && last.segment === segment) {
      return last;
    }
    this.closeText();
    const part: TextPart = {
      kind: 'text',
      id: `turn:${this.turnId}:${String(segment)}:${String(start)}`,
      segment,
      at,
      text: '',
      isOpen: true,
      isPartial: false,
    };
    this.parts.push(part);
    return part;
  }

  private closeText(): void {
    this.parts.forEach((part) => {
      if (part.kind === 'text') {
        part.isOpen = false;
      }
    });
  }
}
