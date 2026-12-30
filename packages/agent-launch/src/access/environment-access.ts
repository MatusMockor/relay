import { LaunchRefusal } from '../launch/launch-failure';
import type { SessionSource, T3Client, T3EnvironmentLink, T3GrantedMode } from '../ports';
import { lowestMode, parseGrantedMode } from './granted-mode';

export interface ReachedEnvironment {
  remoteEnvironmentId: string | undefined;
  granted: T3GrantedMode;
}

export class EnvironmentAccess {
  constructor(
    private readonly client: T3Client,
    private readonly sessions: SessionSource,
  ) {}

  async reach(environmentId: string): Promise<ReachedEnvironment> {
    const session = await this.sessions.current();
    if (environmentId === session.environmentId) {
      return { remoteEnvironmentId: undefined, granted: session.grantedMode };
    }
    const link = await this.reachableLink(environmentId);
    const granted = lowestMode(session.grantedMode, parseGrantedMode(link.access));
    return { remoteEnvironmentId: environmentId, granted };
  }

  private async reachableLink(environmentId: string): Promise<T3EnvironmentLink> {
    const { links } = await this.client.environmentLinks();
    const link = links.find((candidate) => candidate.environmentId === environmentId);
    if (link === undefined) {
      throw new LaunchRefusal('unavailable', 'Vybraný počítač už nie je prepojený s T3 Code.');
    }
    if (link.status === 'expired') {
      throw new LaunchRefusal(
        'machine-expired',
        `Prepojenie s počítačom ${link.label} vypršalo. Treba ho v T3 Code prepojiť znova.`,
      );
    }
    if (link.status === 'unreachable') {
      throw new LaunchRefusal(
        'machine-offline',
        `Počítač ${link.label} je offline. Vlákno sa nespustilo.`,
      );
    }
    return link;
  }
}
