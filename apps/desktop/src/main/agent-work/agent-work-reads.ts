import type { AgentWorkSource } from '@relay/agent-overview';
import { ValidationError } from '@relay/engine';
import type {
  AgentWorkDocument,
  AgentWorkPage,
  AgentWorkRef,
  AgentWorkSearch,
  AgentWorkSearchInput,
  AgentWorkSourceKind,
} from '@relay/shared/domain';
import { type OpenAttachmentInput, OpenAttachmentInputSchema } from '@relay/shared/ipc';
import type { AgentWorkAccess } from './agent-work-access';
import { readable } from './agent-work-failures';
import { untilAborted } from './until-aborted';

const UNUSABLE_FILE_MESSAGE = 'Súbor sa nedá otvoriť. Má neplatný názov alebo viac ako 100 MB.';

export interface AgentWorkReadsDeps {
  readonly access: AgentWorkAccess;
  readonly timeoutMs: number;
  readonly fileTimeoutMs: number;
}

export class AgentWorkReads {
  constructor(private readonly deps: AgentWorkReadsDeps) {}

  earlier(ref: AgentWorkRef, before: string): Promise<AgentWorkPage> {
    return this.read(ref.source, (source, signal) => source.earlier(ref, before, signal));
  }

  document(ref: AgentWorkRef, key: string): Promise<AgentWorkDocument> {
    return this.read(ref.source, (source, signal) => source.document(ref, key, signal));
  }

  resolveLink(ref: AgentWorkRef, path: string): Promise<AgentWorkRef | null> {
    return this.read(ref.source, (source, signal) => source.resolveLink(ref, path, signal));
  }

  search({ source: kind, query }: AgentWorkSearchInput): Promise<AgentWorkSearch> {
    return this.read(kind, (source, signal) => source.search(query, signal));
  }

  async file(ref: AgentWorkRef, fileId: string): Promise<OpenAttachmentInput> {
    const { name, bytes } = await this.read(
      ref.source,
      (source, signal) => source.file(ref, fileId, signal),
      this.deps.fileTimeoutMs,
    );
    const file = OpenAttachmentInputSchema.safeParse({ filename: name, content: bytes });
    if (!file.success) {
      throw new ValidationError(UNUSABLE_FILE_MESSAGE);
    }
    return file.data;
  }

  private async read<Result>(
    kind: AgentWorkSourceKind,
    work: (source: AgentWorkSource, signal: AbortSignal) => Promise<Result>,
    timeoutMs = this.deps.timeoutMs,
  ): Promise<Result> {
    try {
      const { source, signal } = await this.deps.access.enter(kind);
      const timeout = AbortSignal.timeout(timeoutMs);
      const deadline = AbortSignal.any([signal, timeout]);
      return await untilAborted(deadline, () => work(source, deadline));
    } catch (error) {
      this.deps.access.observe(kind, error);
      throw readable(error);
    }
  }
}
