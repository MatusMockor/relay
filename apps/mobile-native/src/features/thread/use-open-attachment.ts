import { describeError } from '@relay/client';
import { useMutation } from '@tanstack/react-query';
import { useAppServices } from '../../app/app-services';
import type { OpenableAttachment } from './attachment-opening';

export interface OpenAttachmentState {
  readonly pending: boolean;
  readonly error: string | null;
  readonly open: () => void;
}

export const useOpenAttachment = (attachment: OpenableAttachment): OpenAttachmentState => {
  const { attachments } = useAppServices();
  const mutation = useMutation({ mutationFn: () => attachments.open(attachment) });
  return {
    pending: mutation.isPending,
    error: mutation.error === null ? null : describeError(mutation.error),
    open: () => {
      mutation.mutate();
    },
  };
};
