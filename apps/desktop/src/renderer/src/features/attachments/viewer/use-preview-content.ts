import { describeError } from '@relay/client';
import type { AttachmentMeta } from '@relay/shared';
import { useEffect, useState } from 'react';
import { readBlobBytes } from '../../../lib/read-blob';
import type { BlobLoader } from '../use-blob-action';
import { decodeText } from './decode-text';

export type PreviewContent =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'url'; readonly url: string }
  | { readonly status: 'text'; readonly text: string };

export interface PreviewContentState {
  readonly content: PreviewContent;
  readonly retry: () => void;
}

const LOADING: PreviewContent = { status: 'loading' };
const TEXT_TYPE = 'text/plain';

export const usePreviewContent = (
  attachment: AttachmentMeta,
  type: string,
  load: BlobLoader,
): PreviewContentState => {
  const [target] = useState(attachment);
  const [content, setContent] = useState<PreviewContent>(LOADING);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    let url: string | null = null;
    const show = (next: PreviewContent) => {
      if (!active) {
        return;
      }
      setContent(next);
    };
    setContent(LOADING);
    load(target)
      .then((blob) => {
        if (type === TEXT_TYPE) {
          return readBlobBytes(blob).then((bytes) => {
            show({ status: 'text', text: decodeText(bytes, target.contentType) });
          });
        }
        if (!active) {
          return undefined;
        }
        const typed = blob.type === type ? blob : blob.slice(0, blob.size, type);
        url = URL.createObjectURL(typed);
        show({ status: 'url', url });
        return undefined;
      })
      .catch((error: unknown) => {
        show({ status: 'error', message: describeError(error) });
      });
    return () => {
      active = false;
      if (url !== null) {
        URL.revokeObjectURL(url);
      }
    };
  }, [target, type, load, attempt]);
  return {
    content,
    retry: () => {
      setAttempt((value) => value + 1);
    },
  };
};
