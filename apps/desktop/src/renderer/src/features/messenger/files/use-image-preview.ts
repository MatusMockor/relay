import { useChatFile } from '@relay/client/react';
import type { ChatFile, ChatMessage } from '@relay/shared';
import { useEffect, useState } from 'react';
import { isPreviewType, mimeOf } from './chat-file-kind';

export type ImagePreview =
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'ready'; readonly url: string };

export const useImagePreview = (message: ChatMessage, file: ChatFile): ImagePreview => {
  const { data: content = null, isError: failed } = useChatFile({
    messageId: message.id,
    fileId: file.id,
  });
  const [url, setUrl] = useState<string | null>(null);
  const usable = content !== null && isPreviewType(content.mimeType);
  useEffect(() => {
    if (content === null || !usable) {
      return undefined;
    }
    const created = URL.createObjectURL(
      new Blob([new Uint8Array(content.bytes)], { type: mimeOf(content.mimeType) }),
    );
    setUrl(created);
    return () => {
      URL.revokeObjectURL(created);
      setUrl(null);
    };
  }, [content, usable]);
  if (failed || (content !== null && !usable)) {
    return { kind: 'failed' };
  }
  return url === null ? { kind: 'loading' } : { kind: 'ready', url };
};
