import type { Clock, T3Capabilities, T3Client, T3EnvironmentLinks, T3Project } from '../ports';
import { loadProjects } from './project-pages';
import { RefreshingCache } from './refreshing-cache';

const LINKS_KEY = 'links';

export class DirectorySnapshot {
  readonly projects: RefreshingCache<T3Project[]>;
  readonly capabilities: RefreshingCache<T3Capabilities>;
  private readonly links: RefreshingCache<T3EnvironmentLinks>;

  constructor(
    readonly accessToken: string,
    localEnvironmentId: string,
    client: T3Client,
    clock: Clock,
    freshForMs: number,
  ) {
    const remote = (environmentId: string): string | undefined =>
      environmentId === localEnvironmentId ? undefined : environmentId;
    this.links = new RefreshingCache(clock, freshForMs, () => client.environmentLinks());
    this.projects = new RefreshingCache(clock, freshForMs, (environmentId) =>
      loadProjects(client, remote(environmentId)),
    );
    this.capabilities = new RefreshingCache(clock, freshForMs, (environmentId) => {
      const target = remote(environmentId);
      return client.capabilities(target === undefined ? {} : { environmentId: target });
    });
  }

  knownLinks(): T3EnvironmentLinks | null {
    return this.links.peek(LINKS_KEY);
  }

  hasFreshLinks(): boolean {
    return this.links.isFresh(LINKS_KEY);
  }

  readLinks(): Promise<T3EnvironmentLinks> {
    return this.links.read(LINKS_KEY);
  }

  async refreshEnvironment(environmentId: string): Promise<void> {
    await Promise.allSettled([
      this.projects.refresh(environmentId),
      this.capabilities.refresh(environmentId),
    ]);
  }

  refreshLinks(): Promise<T3EnvironmentLinks> {
    return this.links.refresh(LINKS_KEY);
  }
}
