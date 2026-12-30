import { useEffect, useRef } from 'react';
import type { ReplyState } from '../../state/ui-store';
import { onReplyLeft } from './leaving-reply';

export const useKeptReply = (keep: (reply: ReplyState) => void): void => {
  const current = useRef(keep);
  current.current = keep;
  useEffect(
    () =>
      onReplyLeft((reply) => {
        current.current(reply);
      }),
    [],
  );
};
