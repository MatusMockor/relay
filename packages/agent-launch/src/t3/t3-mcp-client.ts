import type { z } from 'zod';
import type {
  AccessTokenSource,
  T3Capabilities,
  T3CapabilitiesQuery,
  T3Client,
  T3EnvironmentLinks,
  T3LaunchInput,
  T3LaunchResult,
  T3NewProject,
  T3PreparedUpload,
  T3ProjectPage,
  T3ProjectQuery,
  T3Thread,
  T3ThreadLookup,
  T3UploadInput,
} from '../ports';
import { T3ClientError } from '../ports';
import { replyLost } from './failures';
import { McpTransport } from './mcp-transport';
import { parseMcpUrl } from './mcp-url';
import {
  CapabilitiesSchema,
  CreatedProjectSchema,
  EnvironmentLinksSchema,
  LaunchResultSchema,
  PreparedUploadSchema,
  ProjectPageSchema,
  ThreadListSchema,
} from './t3-result-schemas';

export interface T3McpClientOptions {
  mcpUrl: string;
  tokens: AccessTokenSource;
  clientName?: string;
  readTimeoutMs?: number;
  launchTimeoutMs?: number;
  uploadTimeoutMs?: number;
}

const DEFAULT_CLIENT_NAME = 'relay-agent-launch';
const DEFAULT_READ_TIMEOUT_MS = 15_000;
const DEFAULT_LAUNCH_TIMEOUT_MS = 60_000;
const DEFAULT_UPLOAD_TIMEOUT_MS = 30_000;

export class T3McpClient implements T3Client {
  private readonly url: URL;
  private readonly transport: McpTransport;
  private readonly readTimeoutMs: number;
  private readonly launchTimeoutMs: number;
  private readonly uploadTimeoutMs: number;

  constructor(options: T3McpClientOptions) {
    this.url = parseMcpUrl(options.mcpUrl);
    this.transport = new McpTransport(
      this.url,
      options.tokens,
      options.clientName ?? DEFAULT_CLIENT_NAME,
    );
    this.readTimeoutMs = options.readTimeoutMs ?? DEFAULT_READ_TIMEOUT_MS;
    this.launchTimeoutMs = options.launchTimeoutMs ?? DEFAULT_LAUNCH_TIMEOUT_MS;
    this.uploadTimeoutMs = options.uploadTimeoutMs ?? DEFAULT_UPLOAD_TIMEOUT_MS;
  }

  environmentLinks(): Promise<T3EnvironmentLinks> {
    return this.read('t3_environment_links', {}, EnvironmentLinksSchema);
  }

  projects(query: T3ProjectQuery): Promise<T3ProjectPage> {
    return this.read('t3_project_list', { ...query }, ProjectPageSchema);
  }

  createProject(project: T3NewProject): Promise<{ id: string }> {
    return this.call(
      't3_project_create',
      { ...project },
      CreatedProjectSchema,
      this.launchTimeoutMs,
    );
  }

  capabilities(query: T3CapabilitiesQuery): Promise<T3Capabilities> {
    return this.read('orchestrator_capabilities', { ...query }, CapabilitiesSchema);
  }

  launch(input: T3LaunchInput): Promise<T3LaunchResult> {
    return this.call('t3_thread_launch', { ...input }, LaunchResultSchema, this.launchTimeoutMs);
  }

  async threadsByClientRequestId(lookup: T3ThreadLookup): Promise<T3Thread[]> {
    const { projectId, ...rest } = lookup;
    const target = projectId === undefined ? { allProjects: true } : { projectId };
    const list = await this.read('t3_thread_list', { ...rest, ...target }, ThreadListSchema);
    return list.threads;
  }

  prepareUpload(input: T3UploadInput): Promise<T3PreparedUpload> {
    return this.read('t3_attachment_prepare_upload', { upload: input }, PreparedUploadSchema);
  }

  async putUpload(upload: T3PreparedUpload, bytes: Uint8Array): Promise<void> {
    const target = new URL(upload.relativeUrl, this.url);
    if (target.origin !== this.url.origin) {
      throw new T3ClientError({ kind: 'protocol' }, 'The upload address is not on this T3 Code.');
    }
    const response = await this.postBytes(target, bytes);
    if (!response.ok) {
      throw new T3ClientError(
        { kind: 'protocol' },
        `T3 Code refused the upload with HTTP ${response.status}.`,
      );
    }
  }

  private async postBytes(target: URL, bytes: Uint8Array): Promise<Response> {
    try {
      return await fetch(target, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(this.uploadTimeoutMs),
        headers: { 'content-type': 'application/octet-stream' },
        body: new Uint8Array(bytes),
      });
    } catch (cause) {
      throw new T3ClientError({ kind: 'unreachable' }, 'The upload did not finish.', { cause });
    }
  }

  private read<Value>(
    name: string,
    args: Record<string, unknown>,
    schema: z.ZodType<Value>,
  ): Promise<Value> {
    return this.call(name, args, schema, this.readTimeoutMs);
  }

  private async call<Value>(
    name: string,
    args: Record<string, unknown>,
    schema: z.ZodType<Value>,
    timeoutMs: number,
  ): Promise<Value> {
    const value = await this.transport.callTool({ name, arguments: args, timeoutMs });
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      throw replyLost(`The reply to ${name} has an unexpected shape.`, parsed.error);
    }
    return parsed.data;
  }
}
