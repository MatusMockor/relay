import type { AgentWorkOutput, AgentWorkOutputs } from '@relay/shared/domain';
import { filesOf, groupsOf, type ToolItem, type WorkItem } from './work-items';

const MAX_OUTPUTS = 500;
const NAME_LIMIT = 300;
const WRITING_TOOLS = new Set(['write_file', 'patch']);

interface Found {
  readonly key: string;
  readonly output: AgentWorkOutput;
}

const nameOf = (path: string): string =>
  (path.split(/[\\/]/).findLast((part) => part !== '') ?? path).slice(0, NAME_LIMIT);

const writtenBy = ({ id, at, name, path, state }: ToolItem, entryId: string): Found[] => {
  if (path === null || state !== 'done' || !WRITING_TOOLS.has(name)) {
    return [];
  }
  const file = { id, name: nameOf(path), size: null, mimeType: null, canOpen: false };
  return [{ key: `path:${path}`, output: { kind: 'file', file, entryId, at } }];
};

const outputsIn = (item: WorkItem, entryId: string): Found[] => {
  if (item.kind === 'tool') {
    return writtenBy(item, entryId);
  }
  if (item.kind === 'note') {
    return [];
  }
  return filesOf(item).map((file) => ({
    key: `file:${file.id}`,
    output: { kind: 'file', file, entryId, at: item.at },
  }));
};

export const outputsOf = (items: readonly WorkItem[], complete: boolean): AgentWorkOutputs => {
  const found = groupsOf(items)
    .flatMap((group) => group.flatMap((item) => outputsIn(item, group[0].id)))
    .reverse();
  const newest = new Map<string, AgentWorkOutput>();
  found.forEach(({ key, output }) => {
    newest.set(key, newest.get(key) ?? output);
  });
  return {
    items: [...newest.values()].slice(0, MAX_OUTPUTS),
    complete: complete && newest.size <= MAX_OUTPUTS,
  };
};
