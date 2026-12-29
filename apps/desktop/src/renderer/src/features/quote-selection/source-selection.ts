import { contextAfter, contextBefore, type SourceCitation } from '../side/citation/citation';
import { type Quotable, quotableAt } from './quotable-registry';
import { placeOf, type SelectionPlace } from './selection-place';
import { textAround } from './text-around';

export interface SourceSelection extends Quotable {
  readonly range: Range;
  readonly text: string;
  readonly place: SelectionPlace;
}

const endsWithin = (root: Element, range: Range): boolean => {
  if (root.contains(range.endContainer)) {
    return true;
  }
  const overflow = range.cloneRange();
  overflow.setStartAfter(root);
  return overflow.toString().trim() === '';
};

export const readSelection = (owner: Document): SourceSelection | null => {
  const selection = owner.getSelection();
  if (selection === null || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }
  const range = selection.getRangeAt(0);
  const quotable = quotableAt(range.startContainer);
  if (quotable === null || !endsWithin(quotable.root, range)) {
    return null;
  }
  const text = selection.toString().trim();
  if (text === '') {
    return null;
  }
  return { ...quotable, range, text, place: placeOf(quotable.root, range) };
};

export const citationOfSelection = ({
  root,
  range,
  source,
  text,
}: SourceSelection): SourceCitation => {
  const { before, after } = textAround(root, range);
  return {
    source,
    text,
    start: before.length,
    end: before.length + text.length,
    before: contextBefore(before, before.length),
    after: contextAfter(after, 0),
  };
};
