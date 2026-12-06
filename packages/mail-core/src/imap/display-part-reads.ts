import type { RemoteBodyText } from '@relay/engine';
import { firstMessageId } from '../parser/message-ids';
import {
  type BodyHead,
  safeDisplayStructure,
  sectionOf,
  type StructureNode,
} from './body-text-responses';
import { displayMime } from './display-mime';
import {
  declaredBytes,
  type DisplayGroup,
  type DisplayLeaf,
  type DisplaySelection,
  displaySelection,
  MAX_REQUIRED_LEAVES,
} from './display-sections';
import {
  MAX_HEADER_BYTES,
  MAX_MESSAGE_HEADER_BYTES,
  PartCollector,
} from './display-part-collector';
import { fetchSections, type PartRead, requestOf } from './display-section-fetch';
import { ProtocolBudgetExceededError } from './protocol-budget-error';
import { ReceiveCapExceededError, whenCapExceeded } from './receive-cap-errors';

const groupAllowance = (group: DisplayGroup): number =>
  declaredBytes(group.leaves) + group.leaves.length;

const readRequired = async (
  read: PartRead,
  leaves: readonly DisplayLeaf[],
  collector: PartCollector,
): Promise<boolean> => {
  const header = { key: 'HEADER', start: 0, maxLength: MAX_HEADER_BYTES + 1 };
  const sections = await fetchSections(read, [header, ...requestOf(leaves)]);
  if (sections === null) {
    return false;
  }
  return collector.header(sections.headers ?? null) && collector.required(sections, leaves);
};

const readOptional = async (
  read: PartRead,
  group: DisplayGroup,
  collector: PartCollector,
): Promise<boolean> => {
  const header =
    group.headerSection === null
      ? []
      : [{ key: group.headerSection, start: 0, maxLength: MAX_MESSAGE_HEADER_BYTES + 1 }];
  const outcome = await fetchSections(read, [...header, ...requestOf(group.leaves)]).then(
    (sections) => ({ sections, capped: false }),
    (error: unknown) => {
      if (error instanceof ProtocolBudgetExceededError) {
        throw error;
      }
      return { sections: null, capped: error instanceof ReceiveCapExceededError };
    },
  );
  if (outcome.sections === null) {
    collector.missed();
    return !outcome.capped;
  }
  const { sections } = outcome;
  const messageHeader =
    group.headerSection === null ? null : sectionOf(sections, group.headerSection);
  collector.optional(sections, group, messageHeader);
  return true;
};

const readOptionalGroups = async (
  read: PartRead,
  groups: readonly DisplayGroup[],
  collector: PartCollector,
): Promise<void> => {
  for (const group of groups) {
    if (!collector.fits(groupAllowance(group))) {
      continue;
    }
    if (!(await readOptional(read, group, collector))) {
      return;
    }
  }
};

export const tooLarge = (head: BodyHead, bytes: number): RemoteBodyText => ({
  kind: 'too_large',
  messageIdHeader: firstMessageId(head.envelope?.messageId),
  bytes,
});

const collectParts = async (
  read: PartRead,
  structure: StructureNode,
  selection: DisplaySelection,
  maxBytes: number,
): Promise<RemoteBodyText> => {
  const collector = new PartCollector(maxBytes);
  const required = await readRequired(read, selection.required, collector);
  if (collector.oversized()) {
    return tooLarge(read.head, collector.bytes());
  }
  if (!required) {
    return { kind: 'incomplete', bytes: collector.bytes() };
  }
  await readOptionalGroups(read, selection.optional, collector);
  return {
    kind: 'parts',
    source: displayMime(structure, collector.content()),
    complete: collector.complete(),
    bytes: collector.bytes(),
  };
};

export const readDisplayParts = async (
  read: PartRead,
  maxBytes: number,
): Promise<RemoteBodyText> => {
  const structure = safeDisplayStructure(read.head.bodyStructure);
  if (structure === null) {
    return { kind: 'incomplete', bytes: 0 };
  }
  const selection = displaySelection(structure);
  const { required } = selection;
  if (required.length > MAX_REQUIRED_LEAVES || declaredBytes(required) > maxBytes) {
    return tooLarge(read.head, 0);
  }
  return whenCapExceeded(collectParts(read, structure, selection, maxBytes), () =>
    tooLarge(read.head, 0),
  );
};
