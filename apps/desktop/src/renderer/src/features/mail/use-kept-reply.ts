import { useEffect, useRef } from 'react';
import { type KeepReply, onReplyLeft } from './leaving-reply';

export const useKeptReply = (keep: KeepReply): void => {
  const current = useRef(keep);
  current.current = keep;
  useEffect(() => onReplyLeft((reply) => current.current(reply)), []);
};
