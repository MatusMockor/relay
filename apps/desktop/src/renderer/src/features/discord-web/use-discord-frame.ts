import type { DiscordWebStatus, DiscordWebTarget } from '@relay/shared';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import type { DiscordWebClient } from './discord-web-client';
import { boundsOf } from './frame-bounds';

export type DiscordFrameStatus = DiscordWebStatus | 'opening';

export interface DiscordFrame {
  readonly status: DiscordFrameStatus;
  readonly reload: () => void;
}

export interface DiscordFrameInput {
  readonly client: DiscordWebClient;
  readonly frame: RefObject<HTMLElement | null>;
  readonly target: DiscordWebTarget;
  readonly covered: boolean;
}

export const useDiscordFrame = ({
  client,
  frame,
  target,
  covered,
}: DiscordFrameInput): DiscordFrame => {
  const { serverId, channelId } = target;
  const [status, setStatus] = useState<DiscordFrameStatus>('opening');
  const latest = useRef(0);

  const show = useCallback(
    (reload: boolean) => {
      const element = frame.current;
      if (element === null) {
        return;
      }
      latest.current += 1;
      const turn = latest.current;
      setStatus('opening');
      void client
        .show({
          target: { serverId, channelId },
          bounds: boundsOf(element.getBoundingClientRect()),
          reload,
        })
        .then((next) => {
          if (turn !== latest.current) {
            return;
          }
          setStatus(next);
        });
    },
    [client, frame, serverId, channelId],
  );

  useEffect(() => {
    if (covered) {
      latest.current += 1;
      client.hide();
      return;
    }
    show(false);
  }, [client, covered, show]);

  useEffect(
    () => () => {
      latest.current += 1;
      client.hide();
    },
    [client],
  );

  useEffect(() => {
    const element = frame.current;
    if (element === null) {
      return undefined;
    }
    const place = () => {
      client.setBounds(boundsOf(element.getBoundingClientRect()));
    };
    window.addEventListener('resize', place);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(element);
    return () => {
      window.removeEventListener('resize', place);
      observer?.disconnect();
    };
  }, [client, frame]);

  const reload = useCallback(() => {
    show(true);
  }, [show]);

  return { status, reload };
};
