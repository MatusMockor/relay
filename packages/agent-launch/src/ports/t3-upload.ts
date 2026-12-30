export interface T3UploadInput {
  type: 'image' | 'file';
  name: string;
  mimeType: string;
  sizeBytes: number;
}

export interface T3PreparedUpload {
  attachmentId: string;
  relativeUrl: string;
  uploadUrl?: string;
  expiresAt: string;
}

export interface T3Attachment extends T3UploadInput {
  id: string;
}
