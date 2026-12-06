import { isEntry, type LoadedEntry } from './journal-entry-store';
import {
  type DraftEdit,
  type JournaledSend,
  type ReopenBasis,
  reopenedEntry,
  reopensFrom,
} from './journaled-send';

export type ReopenOutcome =
  | { readonly kind: 'reopened'; readonly entry: JournaledSend }
  | { readonly kind: 'unsaved'; readonly entry: JournaledSend; readonly error: unknown }
  | { readonly kind: 'stale' };

export const STALE_REOPEN: ReopenOutcome = { kind: 'stale' };

export const editableBy = (entry: JournaledSend, basis: ReopenBasis): boolean =>
  entry.messageIdHeader === basis.messageIdHeader &&
  (entry.state === 'reopened' || reopensFrom(entry, basis));

export const editedEntry = (
  loaded: LoadedEntry,
  edit: DraftEdit,
  basis: ReopenBasis,
): JournaledSend | null => {
  if (!isEntry(loaded) || loaded.messageIdHeader !== basis.messageIdHeader) {
    return null;
  }
  if (loaded.state === 'reopened') {
    return { ...loaded, ...edit };
  }
  if (reopensFrom(loaded, basis)) {
    return { ...reopenedEntry(loaded), ...edit };
  }
  throw new Error(`The send journal entry ${loaded.id} is ${loaded.state} and takes no edits`);
};

export const resendableBy = (entry: JournaledSend, basis: ReopenBasis): JournaledSend => {
  if (!editableBy(entry, basis)) {
    throw new Error(
      `The send journal entry ${entry.id} changed and is not sent from this composer`,
    );
  }
  return entry;
};
