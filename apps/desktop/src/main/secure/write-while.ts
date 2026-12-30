export interface ValueSlot<Value> {
  get(): Promise<Value | null>;
  set(value: Value): Promise<void>;
  delete(): Promise<void>;
}

export type SlotWrite<Value> =
  | { readonly kept: false }
  | { readonly kept: true; readonly previous: Value | null };

const isCurrent = (signal: AbortSignal): boolean => !signal.aborted;

const restore = <Value>(slot: ValueSlot<Value>, previous: Value | null): Promise<void> =>
  previous === null ? slot.delete() : slot.set(previous);

export const writeWhile = async <Value>(
  signal: AbortSignal,
  slot: ValueSlot<Value>,
  value: Value,
): Promise<SlotWrite<Value>> => {
  const previous = await slot.get();
  if (!isCurrent(signal)) {
    return { kept: false };
  }
  await slot.set(value);
  if (isCurrent(signal)) {
    return { kept: true, previous };
  }
  await restore(slot, previous);
  return { kept: false };
};
