import { randomBytes } from 'node:crypto';
import {
  fakeEnvironment,
  type FakeAccess,
  type FakeEnvironment,
  type FakeFault,
  type FakeSession,
  type FakeThread,
  type FakeUpload,
  fakeProject,
} from './model';

const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60;

export interface FakeToolCall {
  tool: string;
  arguments: Record<string, unknown>;
}

export class FakeT3State {
  readonly local: FakeEnvironment;
  readonly linked: FakeEnvironment[] = [];
  readonly threads: FakeThread[] = [];
  readonly uploads = new Map<string, FakeUpload>();
  readonly calls: FakeToolCall[] = [];
  readonly mcpSessions = new Map<string, string>();
  readonly sessions = new Map<string, FakeSession>();
  readonly pairingCodes = new Set<string>();
  sessionTtlSeconds = THIRTY_DAYS_SECONDS;
  replyAs: 'json' | 'sse' | 'open-sse' = 'json';
  protocolVersion = '2025-06-18';
  private readonly faults = new Map<string, FakeFault[]>();

  constructor(environmentId: string) {
    this.local = fakeEnvironment({
      environmentId,
      label: '',
      access: 'full-access',
      projects: [fakeProject()],
    });
  }

  environment(environmentId: string | undefined): FakeEnvironment | undefined {
    if (environmentId === undefined || environmentId === this.local.environmentId) {
      return this.local;
    }
    return this.linked.find((candidate) => candidate.environmentId === environmentId);
  }

  issueSession(access: FakeAccess): FakeSession {
    const token = `fake-${randomBytes(12).toString('hex')}`;
    const session = { token, access, expiresAt: Date.now() + this.sessionTtlSeconds * 1000 };
    this.sessions.set(token, session);
    return session;
  }

  addFault(tool: string, fault: FakeFault): void {
    this.faults.set(tool, [...(this.faults.get(tool) ?? []), fault]);
  }

  takeFault(tool: string): FakeFault | null {
    return this.faults.get(tool)?.shift() ?? null;
  }
}
