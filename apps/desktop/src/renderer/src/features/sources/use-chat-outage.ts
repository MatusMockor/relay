import type { ChatConnection } from '@relay/shared';
import { useEffect, useState } from 'react';
import { useOnline } from '../search/use-online';

export const OFFLINE_HOLD_MS = 1_000;
export const CHAT_OUTAGE_TEXT = 'Slack je odpojený, skúšam sa pripojiť.';
export const CHAT_LATE_TEXT = 'Nové správy zo Slacku meškajú, skúšam obnoviť spojenie.';
export const CHAT_SILENT_TEXT =
  'Slack neposiela Relay žiadne udalosti, nové správy preto meškajú. Skontroluj, či sú oba tokeny z tej istej Slack aplikácie, a pripoj Slack znova.';

const LATE_TEXTS: readonly string[] = [CHAT_LATE_TEXT, CHAT_SILENT_TEXT];

export const isChatLate = (outage: string): boolean => LATE_TEXTS.includes(outage);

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
  if (connection.liveInterrupted === true) {
    return CHAT_LATE_TEXT;
  }
  return connection.liveSilent === true ? CHAT_SILENT_TEXT : null;
};
