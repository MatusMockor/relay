import type { MessageStructureObject } from 'imapflow';
import { isCalendarPart, MAX_CALENDAR_PART_BYTES } from '../parser/calendar-part-rules';

export interface CalendarSection {
  readonly part: string;
  readonly encoding: string;
  readonly charset: string;
}

const MAX_ENCODED_BYTES = MAX_CALENDAR_PART_BYTES * 3 + 4096;
const MAX_SECTIONS = 10;
const SECTION_FRAMING_BYTES = 4096;

const filenameOf = (node: MessageStructureObject): string | null =>
  node.dispositionParameters?.filename ?? node.parameters?.name ?? null;

const isCalendarLeaf = (node: MessageStructureObject): boolean =>
  isCalendarPart(node.type, filenameOf(node)) && (node.size ?? 0) <= MAX_ENCODED_BYTES;

const toSection = (node: MessageStructureObject): CalendarSection => ({
  part: node.part ?? 'TEXT',
  encoding: (node.encoding ?? '7bit').toLowerCase(),
  charset: node.parameters?.charset ?? 'utf-8',
});

const collect = (node: MessageStructureObject, leaves: MessageStructureObject[]): void => {
  if (node.type.toLowerCase() === 'message/rfc822') {
    return;
  }
  if (node.childNodes !== undefined) {
    node.childNodes.forEach((child) => {
      collect(child, leaves);
    });
    return;
  }
  if (isCalendarLeaf(node)) {
    leaves.push(node);
  }
};

const calendarLeaves = (structure: MessageStructureObject): MessageStructureObject[] => {
  const leaves: MessageStructureObject[] = [];
  collect(structure, leaves);
  return leaves.slice(0, MAX_SECTIONS);
};

export const calendarSections = (structure: MessageStructureObject): CalendarSection[] =>
  calendarLeaves(structure).map(toSection);

export const calendarPartsAllowance = (structure: MessageStructureObject): number =>
  calendarLeaves(structure).reduce(
    (total, leaf) => total + (leaf.size ?? 0) + SECTION_FRAMING_BYTES,
    0,
  );
