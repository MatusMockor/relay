import type { HermesPending } from './hermes-work-schemas';
import { readOwnMessage } from './own-message';
import { inputItemId } from './row-items';
import type { MessageItem } from './work-items';

interface KnownInput {
  readonly pending: HermesPending;
  readonly at: string;
  readonly isListed: boolean;
}

const isShown = ({ automation, display_kind }: HermesPending): boolean =>
  automation !== true && display_kind !== 'hidden';

const itemOf = ({ pending, at }: KnownInput): MessageItem => {
  const { text, files } = readOwnMessage(pending.text ?? '');
  const id = inputItemId(pending.input_id);
  return { kind: 'message', id, author: 'me', at, text, files, streaming: false };
};

export class InputBook {
  private inputs = new Map<string, KnownInput>();

  get hasQueued(): boolean {
    return [...this.inputs.values()].some(
      ({ isListed, pending }) => isListed && pending.status === 'queued',
    );
  }

  list(pending: readonly HermesPending[], at: string): boolean {
    const listed = new Set(pending.map(({ admission_id }) => admission_id));
    const left = [...this.inputs.values()].filter(
      ({ pending: known }) => !listed.has(known.admission_id),
    );
    this.inputs = new Map(
      [
        ...left.map((input) => ({ ...input, isListed: false })),
        ...pending.map((input) => ({
          pending: input,
          at: this.inputs.get(input.admission_id)?.at ?? at,
          isListed: true,
        })),
      ].map((input) => [input.pending.admission_id, input]),
    );
    return left.some(({ isListed }) => isListed);
  }

  dropUnlisted(): void {
    this.inputs = new Map([...this.inputs].filter(([, { isListed }]) => isListed));
  }

  takeUnlisted(): MessageItem[] {
    const left = [...this.inputs.values()].filter(
      ({ isListed, pending }) => !isListed && isShown(pending),
    );
    this.dropUnlisted();
    return left.map(itemOf);
  }

  items(isQueued: boolean): MessageItem[] {
    return [...this.inputs.values()]
      .filter(({ pending }) => isShown(pending) && (pending.status === 'queued') === isQueued)
      .map(itemOf)
      .filter(({ text, files }) => text !== '' || files.length > 0);
  }
}
