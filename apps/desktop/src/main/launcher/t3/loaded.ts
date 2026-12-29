import type { LauncherFailure } from '@relay/shared/domain';
import { toLauncherFailure } from './t3-failure';

export interface Loaded<Value> {
  readonly value: Value | null;
  readonly failure: LauncherFailure | null;
}

export const loaded = async <Value>(reading: Promise<Value>): Promise<Loaded<Value>> => {
  try {
    return { value: await reading, failure: null };
  } catch (error) {
    return { value: null, failure: toLauncherFailure(error) };
  }
};
