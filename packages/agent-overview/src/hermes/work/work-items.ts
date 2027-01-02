import type { AgentWorkEntry, AgentWorkFile } from '@relay/shared/domain';
import { z } from 'zod';
import { stepDetailOf, stepLabelOf } from './step-labels';

export interface MessageItem {
  readonly kind: 'message';
  readonly id: string;
  readonly author: 'me' | 'agent';
  readonly at: string | null;
  readonly text: string;
  readonly files: readonly string[];
  readonly keys: readonly string[];
  readonly streaming: boolean;
}

export interface ToolItem {
  readonly kind: 'tool';
  readonly id: string;
  readonly at: string | null;
  readonly name: string;
  readonly context: string;
  readonly path: string | null;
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

const requestKeyOf = (keys: readonly string[]): string | null =>
  keys.find((key) => z.uuid().safeParse(key).success) ?? null;

const fileOf = (itemId: string, name: string, index: number): AgentWorkFile => ({
  id: `${String(index)}:${itemId}`.slice(0, 512),
  name,
  size: null,
  mimeType: null,
  canOpen: false,
});

export const filesOf = ({ id, files }: MessageItem): AgentWorkFile[] =>
  files.map((name, index) => fileOf(id, name, index));

const singleOf = (item: MessageItem | NoteItem): AgentWorkEntry => {
  if (item.kind === 'note') {
    const { id, at, label, detail, failed } = item;
    return { kind: 'step', id, at, label, detail, state: failed ? 'failed' : 'done' };
  }
  const { id, at, text, streaming, keys } = item;
  return {
    kind: 'message',
    id,
    author: AUTHORS[item.author],
    at,
    markdown: text,
    streaming,
    files: filesOf(item),
    requestKey: requestKeyOf(keys),
  };
};

export type WorkGroup = readonly [WorkItem, ...WorkItem[]];

const isTool = (item: WorkItem): item is ToolItem => item.kind === 'tool';

const continues = (previous: WorkItem | undefined, item: WorkItem): boolean =>
  previous?.kind === 'tool' &&
  item.kind === 'tool' &&
  (previous.state === 'failed') === (item.state === 'failed');

export const groupsOf = (items: readonly WorkItem[]): WorkGroup[] => {
  const groups: [WorkItem, ...WorkItem[]][] = [];
  items.forEach((item, index) => {
    const group = continues(items[index - 1], item) ? groups.at(-1) : undefined;
    if (group === undefined) {
      groups.push([item]);
      return;
    }
    group.push(item);
  });
  return groups;
};

export const entryOf = ([first, ...rest]: WorkGroup): AgentWorkEntry =>
  first.kind === 'tool' ? toolStep([first, ...rest.filter(isTool)]) : singleOf(first);

export const toEntries = (items: readonly WorkItem[]): AgentWorkEntry[] =>
  groupsOf(items).map(entryOf);
