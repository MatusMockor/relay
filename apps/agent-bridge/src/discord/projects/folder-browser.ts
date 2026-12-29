export interface FolderListing {
  path: string;
  parent: string | null;
  folders: string[];
}

export interface FolderBrowser {
  open(path: string | null): Promise<FolderListing | null>;
}
