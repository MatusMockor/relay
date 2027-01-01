import { createHash } from 'node:crypto';
import type { HermesPending } from './hermes-work-schemas';
import type { NoteItem } from './work-items';

export interface QueueFacts {
  readonly pending: readonly HermesPending[];
  readonly isHeld: boolean;
}

export const isOwnInput = ({ automation, display_kind }: HermesPending): boolean =>
  automation !== true && display_kind !== 'hidden';

const heldIn = ({ pending, isHeld }: QueueFacts): HermesPending[] =>
  isHeld ? pending.filter(({ status }) => status === 'queued') : [];

export const replyKeyOf = (queue: QueueFacts): string => {
  const ids = heldIn(queue).map(({ input_id }) => input_id);
  return ids.length === 0
    ? 'open'
    : `held:${createHash('sha256').update(JSON.stringify(ids)).digest('hex')}`;
};

export const heldNote = (count: number): NoteItem => ({
  kind: 'note',
  id: 'queue:held',
  at: null,
  label:
    count === 1
      ? 'Rad je pozastavený, táto správa v ňom čaká'
      : 'Rad je pozastavený, tieto správy v ňom čakajú',
  detail: null,
  failed: false,
});

const releaseOf = (count: number): string => {
  if (count === 0) {
    return 'aj pozastavený rad. Hermes ho spracuje ako prvý.';
  }
  if (count === 1) {
    return 'aj 1 pozastavenú správu. Hermes ju spracuje ako prvú.';
  }
  const held = count < 5 ? 'pozastavené správy' : 'pozastavených správ';
  return `aj ${String(count)} ${held}. Hermes ich spracuje ako prvé.`;
};

export const replyNoticeOf = (queue: QueueFacts): string | null => {
  const held = heldIn(queue);
  return held.length === 0
    ? null
    : `Odoslaním uvoľníš ${releaseOf(held.filter(isOwnInput).length)}`;
};
