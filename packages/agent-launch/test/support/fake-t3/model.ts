export type FakeAccess =
  | 'read-only'
  | 'approval-required'
  | 'auto-accept-edits'
  | 'auto'
  | 'full-access';

const ACCESS_ORDER: readonly FakeAccess[] = [
  'read-only',
  'approval-required',
  'auto-accept-edits',
  'auto',
  'full-access',
];

export const isAbove = (mode: FakeAccess, ceiling: FakeAccess): boolean =>
  ACCESS_ORDER.indexOf(mode) > ACCESS_ORDER.indexOf(ceiling);

export const lowerOf = (left: FakeAccess, right: FakeAccess): FakeAccess =>
  isAbove(left, right) ? right : left;

export interface FakeProject {
  id: string;
  title: string;
  workspaceRoot: string;
  trackedFolders?: { path: string; name: string; discovered?: boolean }[];
  repositoryIdentity: { canonicalKey: string } | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  archivedAt?: string | null;
}

export interface FakeProvider {
  providerInstanceId: string;
  driverKind: string;
  displayName: string | null;
  models: { id: string; label?: string; favorite?: true }[];
  unlistedModels?: FakeProvider['models'];
  omittedModels?: number | undefined;
  runtimeModes?: Exclude<FakeAccess, 'read-only'>[];
  canRunChildTask: boolean;
  canRunCrossProviderChildTask: boolean;
  constraints: string[];
}

export interface FakeEnvironment {
  environmentId: string;
  label: string;
  status: 'reachable' | 'unreachable' | 'expired';
  access: FakeAccess;
  projects: FakeProject[];
  folders: Record<string, FakeProject['trackedFolders']>;
  providers: FakeProvider[];
  delayMs: number;
  gate: Promise<unknown>;
}

export interface FakeAttachment {
  type: 'image' | 'file';
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

export interface FakeThread {
  threadId: string;
  environmentId: string;
  projectId: string;
  title: string;
  message: string | null;
  instanceId: string;
  model: string;
  runtimeMode: string | null;
  interactionMode: string | null;
  workspaceStrategy: unknown;
  attachments: FakeAttachment[];
  clientRequestId: string | null;
  session: string;
  archived: boolean;
  hiddenLookups: number;
}

export interface FakeUpload {
  attachmentId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  bytes: Buffer | null;
}

export interface FakeSession {
  token: string;
  access: FakeAccess;
  expiresAt: number;
}

export type FakeFault =
  | { type: 'drop-before-run' }
  | { type: 'drop-after-run'; hiddenLookups?: number }
  | { type: 'http-status'; status: number; run: boolean }
  | { type: 'tool-error'; code: string; message: string }
  | { type: 'rpc-error'; code: number; message: string }
  | { type: 'garbled-reply' }
  | { type: 'delay'; milliseconds: number };

export const fakeProject = (overrides: Partial<FakeProject> = {}): FakeProject => ({
  id: 'project-1',
  title: 'Ukážkový projekt',
  workspaceRoot: '/work/example',
  repositoryIdentity: { canonicalKey: 'git.example.test/team/example' },
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-20T10:00:00.000Z',
  deletedAt: null,
  ...overrides,
});

export const fakeProvider = (overrides: Partial<FakeProvider> = {}): FakeProvider => ({
  providerInstanceId: 'agent-1',
  driverKind: 'agent',
  displayName: 'Agent',
  models: [{ id: 'model-1', label: 'Model 1' }],
  canRunChildTask: true,
  canRunCrossProviderChildTask: true,
  constraints: [],
  ...overrides,
});

export const fakeEnvironment = (overrides: Partial<FakeEnvironment> = {}): FakeEnvironment => ({
  environmentId: 'env-linked',
  label: 'Mac',
  status: 'reachable',
  access: 'auto-accept-edits',
  projects: [fakeProject({ id: 'linked-project-1' })],
  folders: {},
  providers: [fakeProvider()],
  delayMs: 0,
  gate: Promise.resolve(),
  ...overrides,
});
