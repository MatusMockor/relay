import type { DiscordLaunchService } from '@relay/shared';
import { useEffect, useState } from 'react';
import { useAppContext } from '../../data/hooks/services-context';

export const SLOW_AFTER_MS = 30_000;

export const useSlowConnection = ({ connectingSince }: DiscordLaunchService): boolean => {
  const { now } = useAppContext();
  const [slowSince, setSlowSince] = useState<string | null>(null);
  useEffect(() => {
    if (connectingSince === null) {
      return undefined;
    }
    const elapsed = (now?.() ?? new Date()).getTime() - Date.parse(connectingSince);
    const timer = setTimeout(
      () => {
        setSlowSince(connectingSince);
      },
      Math.max(0, SLOW_AFTER_MS - elapsed),
    );
    return () => {
      clearTimeout(timer);
    };
  }, [connectingSince, now]);
  return connectingSince !== null && slowSince === connectingSince;
};
