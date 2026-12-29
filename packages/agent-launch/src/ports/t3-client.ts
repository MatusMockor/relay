import type {
  T3Capabilities,
  T3CapabilitiesQuery,
  T3EnvironmentLinks,
  T3NewProject,
  T3ProjectPage,
  T3ProjectQuery,
} from './t3-directory';
import type { T3LaunchInput, T3LaunchResult, T3Thread, T3ThreadLookup } from './t3-launch';
import type { T3PreparedUpload, T3UploadInput } from './t3-upload';

export interface T3Client {
  environmentLinks(): Promise<T3EnvironmentLinks>;
  projects(query: T3ProjectQuery): Promise<T3ProjectPage>;
  createProject(project: T3NewProject): Promise<{ id: string }>;
  capabilities(query: T3CapabilitiesQuery): Promise<T3Capabilities>;
  launch(input: T3LaunchInput): Promise<T3LaunchResult>;
  threadsByClientRequestId(lookup: T3ThreadLookup): Promise<T3Thread[]>;
  prepareUpload(input: T3UploadInput): Promise<T3PreparedUpload>;
  putUpload(upload: T3PreparedUpload, bytes: Uint8Array): Promise<void>;
}
