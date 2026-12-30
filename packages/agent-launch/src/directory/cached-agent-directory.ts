import { actionsWithin } from '../access/action-plan';
import { allowsMode, lowestMode, parseGrantedMode } from '../access/granted-mode';
import type {
  AgentAction,
  AgentDirectory,
  LaunchAgent,
  LaunchMachine,
  LaunchProject,
  ModelReference,
  ProjectAccess,
  ProjectLists,
  T3Session,
} from '../contract';
import {
  type Clock,
  type SessionSource,
  type T3Capabilities,
  T3ClientError,
  type T3ClientFailure,
  type T3Client,
  type T3EnvironmentLinks,
  type T3GrantedMode,
} from '../ports';
import { inTime } from './deadline';
import { isUsable, linkedMachine, localMachine, toLaunchAgents } from './directory-mapper';
import { DirectorySnapshot } from './directory-snapshot';
import type { MachineCertainty, MachineReport, MachineReporter } from './machine-report';
import { toLaunchProjects } from './project-mapper';
import type { RefreshingCache } from './refreshing-cache';

export interface CachedAgentDirectoryOptions {
  client: T3Client;
  sessions: SessionSource;
  clock: Clock;
  localLabel?: string;
  freshForMs?: number;
  answerWithinMs?: number;
  refreshWithinMs?: number;
}

const DEFAULT_LOCAL_LABEL = 'Tento počítač';
const DEFAULT_FRESH_FOR_MS = 60_000;
const DEFAULT_ANSWER_WITHIN_MS = 1200;
const DEFAULT_REFRESH_WITHIN_MS = 10_000;

const SAYS_NOTHING_WORKS: ReadonlySet<T3ClientFailure['kind']> = new Set([
  'sign-in-required',
  'unreachable',
]);

const certaintyOf = (
  links: T3EnvironmentLinks | null,
  snapshot: DirectorySnapshot,
): MachineCertainty => {
  if (links === null) {
    return 'incomplete';
  }
  return snapshot.hasFreshLinks() ? 'verified' : 'stale';
};

interface View {
  session: T3Session;
  snapshot: DirectorySnapshot;
}

export class CachedAgentDirectory
  implements AgentDirectory, MachineReporter, ProjectLists, ProjectAccess
{
  private readonly localLabel: string;
  private readonly freshForMs: number;
  private readonly answerWithinMs: number;
  private readonly refreshWithinMs: number;
  private snapshot: DirectorySnapshot | null = null;
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly options: CachedAgentDirectoryOptions) {
    this.localLabel = options.localLabel ?? DEFAULT_LOCAL_LABEL;
    this.freshForMs = options.freshForMs ?? DEFAULT_FRESH_FOR_MS;
    this.answerWithinMs = options.answerWithinMs ?? DEFAULT_ANSWER_WITHIN_MS;
    this.refreshWithinMs = options.refreshWithinMs ?? DEFAULT_REFRESH_WITHIN_MS;
  }

  start(): void {
    this.stop();
    const refresh = (): void => {
      this.refreshAll().catch(() => undefined);
    };
    refresh();
    this.timer = setInterval(refresh, this.freshForMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer === null) {
      return;
    }
    clearInterval(this.timer);
    this.timer = null;
  }

  async refreshAll(): Promise<void> {
    const { session, snapshot } = await this.view();
    const linked = this.refreshLinked(snapshot);
    await Promise.allSettled([snapshot.refreshEnvironment(session.environmentId), linked]);
    await linked;
  }

  async machines(): Promise<LaunchMachine[]> {
    const { machines } = await this.machineReport();
    return machines;
  }

  async machineReport(): Promise<MachineReport> {
    const view = await this.view();
    return this.report(view, await this.linksIfKnown(view.snapshot));
  }

  async refreshMachines(): Promise<MachineReport> {
    const view = await this.view();
    return this.report(view, await this.refreshedLinks(view.snapshot));
  }

  async projects(environmentId: string): Promise<LaunchProject[]> {
    const view = await this.view();
    const projects = await this.readFrom(view, view.snapshot.projects, environmentId);
    return toLaunchProjects(environmentId, projects ?? []);
  }

  async agents(
    environmentId: string,
    wanted: readonly ModelReference[] = [],
  ): Promise<LaunchAgent[]> {
    const answerBy = performance.now() + this.answerWithinMs;
    const view = await this.view();
    const capabilities = await this.readFrom(view, view.snapshot.capabilities, environmentId);
    if (capabilities === null) {
      return [];
    }
    const providers = capabilities.providers.filter(isUsable);
    const search = view.snapshot.modelSearch(environmentId, providers);
    if (this.isReachable(view, environmentId)) {
      await inTime(search.run(wanted), Math.max(0, answerBy - performance.now()));
    }
    return toLaunchAgents(search.providers(providers, wanted));
  }

  async refreshProjects(environmentId: string): Promise<LaunchProject[]> {
    const { snapshot } = await this.view();
    return toLaunchProjects(environmentId, await snapshot.reloadProjects(environmentId));
  }

  async canAddProjects(environmentId: string): Promise<boolean> {
    return allowsMode(await this.grantedMode(environmentId), 'full-access');
  }

  async allowedActions(environmentId: string): Promise<AgentAction[]> {
    return actionsWithin(await this.grantedMode(environmentId));
  }

  private async grantedMode(environmentId: string): Promise<T3GrantedMode> {
    const view = await this.view();
    const { session, snapshot } = view;
    const isLocal = environmentId === session.environmentId;
    const links = isLocal ? null : await this.linksInTime(snapshot);
    const link = links?.links.find((candidate) => candidate.environmentId === environmentId);
    if (!isLocal && (link === undefined || link.status === 'expired')) {
      return 'read-only';
    }
    const capabilities = await this.knownCapabilities(view, environmentId);
    return lowestMode(
      session.grantedMode,
      ...(link === undefined ? [] : [parseGrantedMode(link.access)]),
      ...(capabilities === null ? [] : [capabilities.runtimeMode]),
    );
  }

  private async knownCapabilities(
    view: View,
    environmentId: string,
  ): Promise<T3Capabilities | null> {
    try {
      return await this.readFrom(view, view.snapshot.capabilities, environmentId);
    } catch (error) {
      if (error instanceof T3ClientError && error.failure.kind !== 'sign-in-required') {
        return null;
      }
      throw error;
    }
  }

  private async view(): Promise<View> {
    const session = await this.options.sessions.current();
    if (this.snapshot?.accessToken !== session.accessToken) {
      this.snapshot = new DirectorySnapshot(
        session.accessToken,
        session.environmentId,
        this.options.client,
        this.options.clock,
        this.freshForMs,
      );
    }
    return { session, snapshot: this.snapshot };
  }

  private async refreshLinked(snapshot: DirectorySnapshot): Promise<void> {
    const { links } = await snapshot.refreshLinks();
    const reachable = links.filter(({ status }) => status === 'reachable');
    await Promise.all(reachable.map((link) => snapshot.refreshEnvironment(link.environmentId)));
  }

  private report({ session, snapshot }: View, links: T3EnvironmentLinks | null): MachineReport {
    const local = localMachine(session.environmentId, this.localLabel);
    return {
      certainty: certaintyOf(links, snapshot),
      machines: [local, ...(links?.links ?? []).map(linkedMachine)],
    };
  }

  private async refreshedLinks(snapshot: DirectorySnapshot): Promise<T3EnvironmentLinks | null> {
    try {
      const answer = await inTime(snapshot.refreshLinks(), this.refreshWithinMs);
      return answer?.value ?? snapshot.knownLinks();
    } catch (error) {
      if (error instanceof T3ClientError && error.failure.kind !== 'sign-in-required') {
        return snapshot.knownLinks();
      }
      throw error;
    }
  }

  private async linksIfKnown(snapshot: DirectorySnapshot): Promise<T3EnvironmentLinks | null> {
    try {
      return await this.linksInTime(snapshot);
    } catch (error) {
      if (error instanceof T3ClientError && !SAYS_NOTHING_WORKS.has(error.failure.kind)) {
        return null;
      }
      throw error;
    }
  }

  private async linksInTime(snapshot: DirectorySnapshot): Promise<T3EnvironmentLinks | null> {
    const answer = await inTime(snapshot.readLinks(), this.answerWithinMs);
    return answer?.value ?? null;
  }

  private async readFrom<Value>(
    view: View,
    cache: RefreshingCache<Value>,
    environmentId: string,
  ): Promise<Value | null> {
    if (!this.isReachable(view, environmentId)) {
      return cache.peek(environmentId);
    }
    const answer = await inTime(cache.read(environmentId), this.answerWithinMs);
    if (answer === null) {
      throw new T3ClientError({ kind: 'unreachable' }, 'T3 Code did not answer in time.');
    }
    return answer.value;
  }

  private isReachable({ snapshot }: View, environmentId: string): boolean {
    const links = snapshot.knownLinks()?.links ?? [];
    const link = links.find((known) => known.environmentId === environmentId);
    return link === undefined || link.status === 'reachable';
  }
}
