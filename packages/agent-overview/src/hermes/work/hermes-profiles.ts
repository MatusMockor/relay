import type { HermesWorkTarget } from '@relay/shared/domain';
import { HermesProfilesSchema } from '../hermes-schemas';
import type { HermesCaller } from './hermes-work-socket';

export const readProfiles = async (caller: HermesCaller): Promise<HermesWorkTarget[]> => {
  const { profiles } = await caller.call('profiles.list', {}, HermesProfilesSchema);
  return profiles.map(({ name, display_name }) => ({
    profile: name,
    label: display_name?.trim() || name,
  }));
};
