import type { AddProjectFailureReason } from '@relay/agent-launch';
import type { FolderListing } from './folder-browser';

export type ProjectAdding =
  | { name: 'browsing'; listing: FolderListing; page: number | undefined; isUnreadable: boolean }
  | { name: 'confirming'; path: string }
  | { name: 'creating' }
  | { name: 'refused'; reason: AddProjectFailureReason; path: string | null };
