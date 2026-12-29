import { actionsWithin } from '../access/action-plan';
import { lowestMode, parseGrantedMode } from '../access/granted-mode';
import type {
  AgentAction,
  AgentDirectory,
  LaunchAgent,
  LaunchMachine,
  LaunchProject,
  T3Session,
} from '../contract';
import {
  type Clock,
  type SessionSource,
  type T3Capabilities,
  T3ClientError,
  type T3Client,
  type T3EnvironmentLink,
  type T3EnvironmentLinks,
} from '../ports';
import { inTime } from './deadline';
import { linkedMachine, localMachine, toLaunchAgents, toLaunchProjects } from './directory-mapper';
import { DirectorySnapshot } from './directory-snapshot';
import type { RefreshingCache } from './refreshing-cache';

export interface CachedAgentDirectoryOptions {
  client: T3Client;
  sessions: SessionSource;
  clock: Clock;
  localLabel?: string;
  freshForMs?: number;
  answerWithinMs?: number;
}

const DEFAULT_LOCAL_LABEL = 'Tento počítač';
const DEFAULT_FRESH_FOR_MS = 60_000;
const DEFAULT_ANSWER_WITHIN_MS = 1200;

interface View {
  session: T3Session;
  snapshot: DirectorySnapshot;
}

export class CachedAgentDirectory implements AgentDirectory {
  private readonly localLabel: string;
  private readonly freshForMs: number;
  private readonly answerWithinMs: number;
  private snapshot: DirectorySnapshot | null = null;
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly options: CachedAgentDirectoryOptions) {
    this.localLabel = options.localLabel ?? DEFAULT_LOCAL_LABEL;
    this.freshForMs = options.freshForMs ?? DEFAULT_FRESH_FOR_MS;
    this.answerWithinMs = options.answerWithinMs ?? DEFAULT_ANSWER_WITHIN_MS;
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
    const links = await snapshot.refreshLinks();
    const reachable = links.links.filter(({ status }) => status === 'reachable');
    const environments = [session.environmentId, ...reachable.map((link) => link.environmentId)];
    await Promise.allSettled(
      environments.flatMap((environmentId) => [
        snapshot.projects.refresh(environmentId),
        snapshot.capabilities.refresh(environmentId),
      ]),
    );
  }

  async machines(): Promise<LaunchMachine[]> {
    const { session, snapshot } = await this.view();
    const local = localMachine(session.environmentId, this.localLabel);
    const links = await this.linksInTime(snapshot);
    return [local, ...(links?.links ?? []).map(linkedMachine)];
  }

  async projects(environmentId: string): Promise<LaunchProject[]> {
    const view = await this.view();
    const projects = await this.readFrom(view, view.snapshot.projects, environmentId);
    return toLaunchProjects(environmentId, projects ?? []);
  }

  async agents(environmentId: string): Promise<LaunchAgent[]> {
    const view = await this.view();
    const capabilities = await this.readFrom(view, view.snapshot.capabilities, environmentId);
    return toLaunchAgents(capabilities?.providers ?? []);
  }

  async allowedActions(environmentId: string): Promise<AgentAction[]> {
    const view = await this.view();
    const { session, snapshot } = view;
    const isLocal = environmentId === session.environmentId;
    const links = isLocal ? null : await this.linksInTime(snapshot);
    const link = links?.links.find((candidate) => candidate.environmentId === environmentId);
    if (!isLocal && (link === undefined || link.status === 'expired')) {
      return [];
    }
    const capabilities = await this.knownCapabilities(view, environmentId);
    const granted = lowestMode(
      session.grantedMode,
      ...(link === undefined ? [] : [parseGrantedMode(link.access)]),
      ...(capabilities === null ? [] : [capabilities.runtimeMode]),
    );
    return actionsWithin(granted);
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

  private async linksInTime(snapshot: DirectorySnapshot): Promise<T3EnvironmentLinks | null> {
    const answer = await inTime(snapshot.readLinks(), this.answerWithinMs);
    return answer?.value ?? null;
  }

  private async readFrom<Value>(
    view: View,
    cache: RefreshingCache<Value>,
    environmentId: string,
  ): Promise<Value | null> {
    const link = this.knownLink(view, environmentId);
    if (link !== null && link.status !== 'reachable') {
      return cache.peek(environmentId);
    }
    const answer = await inTime(cache.read(environmentId), this.answerWithinMs);
    if (answer === null) {
      throw new T3ClientError({ kind: 'unreachable' }, 'T3 Code did not answer in time.');
    }
    return answer.value;
  }

  private knownLink(view: View, environmentId: string): T3EnvironmentLink | null {
    const links = view.snapshot.knownLinks()?.links ?? [];
    return links.find((link) => link.environmentId === environmentId) ?? null;
  }
}
