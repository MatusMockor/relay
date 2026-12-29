import { type CurrentApplication, readCurrentApplication } from '../discord';
import type {
  ApplicationInspection,
  ApplicationInspector,
  ApplicationOwner,
} from './application-inspector';
import { reviewSettings } from './review-settings';

const ownerOf = ({ team, owner }: CurrentApplication): ApplicationOwner => {
  if (team !== undefined && team !== null) {
    return { kind: 'team', name: team.name };
  }
  if (owner === undefined || owner === null) {
    return { kind: 'unknown' };
  }
  const { id, username, global_name: displayName } = owner;
  const name = displayName ? `${displayName} (${username})` : username;
  return { kind: 'user', id, name };
};

export class DiscordApplicationInspector implements ApplicationInspector {
  constructor(private readonly apiUrl?: string) {}

  async inspect(botToken: string): Promise<ApplicationInspection> {
    const result = await readCurrentApplication(botToken, this.apiUrl);
    if (result.status !== 'ok') {
      return { status: result.status };
    }
    const { application } = result;
    return {
      status: 'found',
      application: {
        id: application.id,
        name: application.name,
        owner: ownerOf(application),
        concerns: reviewSettings(application),
      },
    };
  }
}
