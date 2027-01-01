import { Buffer } from 'node:buffer';
import type { AgentWorkUpload } from '@relay/shared/domain';
import type { HermesCaller } from './hermes-work-socket';
import { HermesAttachedFileSchema, HermesAttachedImageSchema } from './hermes-work-schemas';

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

interface SessionAddress {
  readonly session_id: string;
  readonly profile: string;
}

interface ComposedPrompt {
  readonly text: string;
  readonly attachments: readonly { readonly path: string; readonly mime: string }[];
}

const base64 = ({ bytes }: AgentWorkUpload): string =>
  Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');

export const composePrompt = async (
  caller: HermesCaller,
  address: SessionAddress,
  text: string,
  files: readonly AgentWorkUpload[],
): Promise<ComposedPrompt> => {
  const attachments: { path: string; mime: string }[] = [];
  const references: string[] = [];
  for (const file of files) {
    if (IMAGE_TYPES.has(file.mimeType)) {
      const { path, mime } = await caller.call(
        'image.attach_bytes',
        { ...address, content_base64: base64(file), filename: file.name },
        HermesAttachedImageSchema,
      );
      attachments.push({ path, mime });
      continue;
    }
    const type = file.mimeType || 'application/octet-stream';
    const { ref_text } = await caller.call(
      'file.attach',
      { ...address, name: file.name, data_url: `data:${type};base64,${base64(file)}` },
      HermesAttachedFileSchema,
    );
    references.push(ref_text);
  }
  return { text: [text.trim(), ...references].filter(Boolean).join('\n\n'), attachments };
};
