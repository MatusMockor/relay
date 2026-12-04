export interface AttachmentReadLimit {
  readonly maxContentBytes: number;
  readonly maxSourceBytes: number;
}

const BASE64_LINE_OVERHEAD = 1.37;
const HEADER_ALLOWANCE_BYTES = 1_048_576;

export const attachmentReadLimit = (maxContentBytes: number): AttachmentReadLimit => ({
  maxContentBytes,
  maxSourceBytes: Math.ceil(maxContentBytes * BASE64_LINE_OVERHEAD) + HEADER_ALLOWANCE_BYTES,
});
