import type { AddProjectFailureReason } from '@relay/agent-launch';
import type { FolderListing } from './folder-browser';

export type AddRefusalReason = AddProjectFailureReason | 'folder-not-allowed';

export type AddingStep =
  | { name: 'browsing'; listing: FolderListing; page: number | undefined; isUnreadable: boolean }
  | { name: 'confirming'; path: string }
  | { name: 'creating' }
  | { name: 'refused'; reason: AddRefusalReason; path: string | null };

export type ProjectAdding = AddingStep & { environmentId: string };

export interface FolderLoad {
  environmentId: string;
}
