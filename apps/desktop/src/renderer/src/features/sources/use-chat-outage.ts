import type { ChatConnection } from '@relay/shared';
import { useEffect, useState } from 'react';
import { useOnline } from '../search/use-online';

export const OFFLINE_HOLD_MS = 1_000;
export const CHAT_OUTAGE_TEXT = 'Slack je odpojený, skúšam sa pripojiť.';
export const CHAT_LATE_TEXT = 'Nové správy zo Slacku meškajú, skúšam obnoviť spojenie.';

const useLastingOffline = (): boolean => {
  const online = useOnline();
  const [lasting, setLasting] = useState(false);
  useEffect(() => {
    if (online) {
      setLasting(false);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setLasting(true);
    }, OFFLINE_HOLD_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [online]);
  return lasting && !online;
};

export const useChatOutage = (connection: ChatConnection | undefined): string | null => {
  const offline = useLastingOffline();
  if (connection === undefined || connection.status === 'error') {
    return null;
  }
  if (offline || connection.status === 'connecting') {
    return CHAT_OUTAGE_TEXT;
  }
  return connection.liveInterrupted === true ? CHAT_LATE_TEXT : null;
};
