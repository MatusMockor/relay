import type { AgentWorkEntry, AgentWorkFile } from '@relay/shared/domain';
import { stepDetailOf, stepLabelOf } from './step-labels';

export interface MessageItem {
  readonly kind: 'message';
  readonly id: string;
  readonly author: 'me' | 'agent';
  readonly at: string | null;
  readonly text: string;
  readonly files: readonly string[];
  readonly streaming: boolean;
}

export interface ToolItem {
  readonly kind: 'tool';
  readonly id: string;
  readonly at: string | null;
  readonly name: string;
  readonly context: string;
  readonly state: 'running' | 'done' | 'failed';
}

export interface NoteItem {
  readonly kind: 'note';
  readonly id: string;
  readonly at: string | null;
  readonly label: string;
  readonly detail: string | null;
  readonly failed: boolean;
}

export type WorkItem = MessageItem | ToolItem | NoteItem;

const AUTHORS = {
  me: { kind: 'me', name: 'Ty' },
  agent: { kind: 'agent', name: 'Hermes' },
} as const;

export const toolItemId = (callId: string): string => `tool:${callId}`.slice(0, 512);

const stateOf = (tools: readonly ToolItem[]): ToolItem['state'] => {
  if (tools.some(({ state }) => state === 'running')) {
    return 'running';
  }
  return tools.some(({ state }) => state === 'failed') ? 'failed' : 'done';
};

const toolStep = (tools: readonly [ToolItem, ...ToolItem[]]): AgentWorkEntry => {
  const state = stateOf(tools);
  return {
    kind: 'step',
    id: tools[0].id,
    at: tools[0].at,
    label: stepLabelOf(tools, state),
    detail: stepDetailOf(tools),
    state,
  };
};

const fileOf = (itemId: string, name: string, index: number): AgentWorkFile => ({
  id: `${String(index)}:${itemId}`.slice(0, 512),
  name,
  size: null,
  mimeType: null,
});

const entryOf = (item: MessageItem | NoteItem): AgentWorkEntry => {
  if (item.kind === 'note') {
    const { id, at, label, detail, failed } = item;
    return { kind: 'step', id, at, label, detail, state: failed ? 'failed' : 'done' };
  }
  const { id, at, text, streaming, files } = item;
  return {
    kind: 'message',
    id,
    author: AUTHORS[item.author],
    at,
    markdown: text,
    streaming,
    files: files.map((name, index) => fileOf(id, name, index)),
    requestKey: null,
  };
};

export const toEntries = (items: readonly WorkItem[]): AgentWorkEntry[] => {
  const entries: AgentWorkEntry[] = [];
  let tools: ToolItem[] = [];
  const flush = () => {
    const [first, ...rest] = tools;
    if (first !== undefined) {
      entries.push(toolStep([first, ...rest]));
    }
    tools = [];
  };
  items.forEach((item) => {
    if (item.kind === 'tool') {
      if (tools.some(({ state }) => (state === 'failed') !== (item.state === 'failed'))) {
        flush();
      }
      tools.push(item);
      return;
    }
    flush();
    entries.push(entryOf(item));
  });
  flush();
  return entries;
};
