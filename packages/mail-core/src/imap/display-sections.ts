import type { StructureNode } from './body-text-responses';

export const MAX_REQUIRED_LEAVES = 20;
const MAX_OPTIONAL_GROUPS = 10;

export interface DisplayLeaf {
  readonly node: StructureNode;
  readonly section: string;
  readonly size: number;
}

export interface DisplayGroup {
  readonly message: StructureNode | null;
  readonly digest: boolean;
  readonly headerSection: string | null;
  readonly leaves: DisplayLeaf[];
}

export interface DisplaySelection {
  readonly required: readonly DisplayLeaf[];
  readonly optional: readonly DisplayGroup[];
}

interface WalkState {
  readonly required: DisplayLeaf[];
  readonly optional: DisplayGroup[];
}

const BODY_TYPES = new Set(['text/plain', 'text/html']);
const EMBEDDED_ENCODINGS = new Set(['', '7bit', '8bit', 'binary']);

const lower = (value: string | undefined): string => (value ?? '').trim().toLowerCase();

const isInline = (node: StructureNode): boolean => ['', 'inline'].includes(lower(node.disposition));

const hasFilename = (node: StructureNode): boolean =>
  lower(node.dispositionParameters?.filename) !== '' || lower(node.parameters?.name) !== '';

const isEmbeddedMessage = (node: StructureNode): boolean =>
  lower(node.type) === 'message/rfc822' &&
  lower(node.disposition) === 'inline' &&
  EMBEDDED_ENCODINGS.has(lower(node.encoding)) &&
  node.childNodes?.length === 1;

const sectionOf = (node: StructureNode, wrapper: string | null): string => {
  const part = node.part ?? 'TEXT';
  return wrapper !== null && part === wrapper ? `${part}.TEXT` : part;
};

const leafOf = (node: StructureNode, wrapper: string | null): DisplayLeaf => ({
  node,
  section: sectionOf(node, wrapper),
  size: node.size ?? 0,
});

const visitLeaf = (node: StructureNode, state: WalkState, group: DisplayGroup | null): void => {
  const type = lower(node.type);
  const wrapper = group?.message?.part ?? null;
  if (BODY_TYPES.has(type) && isInline(node) && !hasFilename(node)) {
    (group?.leaves ?? state.required).push(leafOf(node, wrapper));
    return;
  }
  if (type !== 'message/delivery-status' || !isInline(node)) {
    return;
  }
  if (group !== null) {
    group.leaves.push(leafOf(node, wrapper));
    return;
  }
  state.optional.push({
    message: null,
    digest: false,
    headerSection: null,
    leaves: [leafOf(node, null)],
  });
};

const digestItem = (node: StructureNode, part: string): DisplayGroup => ({
  message: null,
  digest: true,
  headerSection: `${part}.MIME`,
  leaves: [leafOf(node, null)],
});

const walk = (
  node: StructureNode,
  state: WalkState,
  group: DisplayGroup | null,
  parentType = '',
): void => {
  const type = lower(node.type);
  if (type.startsWith('multipart/')) {
    (node.childNodes ?? []).forEach((child) => {
      walk(child, state, group, type);
    });
    return;
  }
  const digest = parentType === 'multipart/digest' && type === 'message/rfc822';
  if (digest && !isEmbeddedMessage(node) && group === null && node.part !== undefined) {
    state.optional.push(digestItem(node, node.part));
    return;
  }
  if (isEmbeddedMessage(node)) {
    if (group !== null || node.part === undefined) {
      return;
    }
    const embedded: DisplayGroup = {
      message: node,
      digest: false,
      headerSection: `${node.part}.HEADER`,
      leaves: [],
    };
    (node.childNodes ?? []).forEach((child) => {
      walk(child, state, embedded);
    });
    state.optional.push(embedded);
    return;
  }
  visitLeaf(node, state, group);
};

export const displaySelection = (structure: StructureNode): DisplaySelection => {
  const state: WalkState = { required: [], optional: [] };
  walk(structure, state, null);
  const optional = state.optional.filter((group) => group.leaves.length > 0);
  return { required: state.required, optional: optional.slice(0, MAX_OPTIONAL_GROUPS) };
};

export const declaredBytes = (leaves: readonly DisplayLeaf[]): number =>
  leaves.reduce((total, leaf) => total + leaf.size, 0);
