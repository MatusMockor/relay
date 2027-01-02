import type { AgentWorkTargetsOf } from '@relay/agent-overview';
import { ForbiddenError, type Logger } from '@relay/engine';
import type { AgentWorkProblem, AgentWorkSourceKind, AgentWorkTargets } from '@relay/shared/domain';
import type { AgentWorkAccess } from './agent-work-access';
import { isUnexpected, problemOf } from './agent-work-failures';
import { untilAborted } from './until-aborted';

interface SourceTargets<Kind extends AgentWorkSourceKind> {
  readonly targets: AgentWorkTargetsOf<Kind> | null;
  readonly problem?: AgentWorkProblem;
  readonly sourceKey?: string;
}

export interface AgentWorkTargetReaderDeps {
  readonly access: AgentWorkAccess;
  readonly logger: Logger;
  readonly timeoutMs: number;
}

const NOT_CONNECTED = { targets: null };

export class AgentWorkTargetReader {
  constructor(private readonly deps: AgentWorkTargetReaderDeps) {}

  async read(only?: AgentWorkSourceKind): Promise<AgentWorkTargets> {
    const [hermes, paperclip] = await Promise.all([
      this.asked('hermes', only),
      this.asked('paperclip', only),
    ]);
    return {
      hermes: hermes.targets,
      paperclip: paperclip.targets,
      problems: {
        ...(hermes.problem === undefined ? {} : { hermes: hermes.problem }),
        ...(paperclip.problem === undefined ? {} : { paperclip: paperclip.problem }),
      },
      sourceKeys: {
        ...(hermes.sourceKey === undefined ? {} : { hermes: hermes.sourceKey }),
        ...(paperclip.sourceKey === undefined ? {} : { paperclip: paperclip.sourceKey }),
      },
    };
  }

  private asked<Kind extends AgentWorkSourceKind>(
    kind: Kind,
    only: AgentWorkSourceKind | undefined,
  ): Promise<SourceTargets<Kind>> {
    return only === undefined || only === kind ? this.of(kind) : Promise.resolve(NOT_CONNECTED);
  }

  private async of<Kind extends AgentWorkSourceKind>(kind: Kind): Promise<SourceTargets<Kind>> {
    try {
      const { source, signal, identity } = await this.deps.access.enter(kind);
      const timeout = AbortSignal.timeout(this.deps.timeoutMs);
      const deadline = AbortSignal.any([signal, timeout]);
      const targets = await untilAborted(deadline, () => source.targets(deadline));
      return { targets, sourceKey: identity };
    } catch (error) {
      this.deps.access.observe(kind, error);
      return this.without(kind, error);
    }
  }

  private without<Kind extends AgentWorkSourceKind>(
    kind: Kind,
    error: unknown,
  ): SourceTargets<Kind> {
    if (error instanceof ForbiddenError) {
      return NOT_CONNECTED;
    }
    if (isUnexpected(error)) {
      this.deps.logger.warn('Agent work targets failed unexpectedly', { source: kind, error });
    }
    const problem = problemOf(error);
    if (problem.code === 'notConfigured') {
      return NOT_CONNECTED;
    }
    return { targets: problem.code === 'signInRequired' ? null : [], problem };
  }
}
