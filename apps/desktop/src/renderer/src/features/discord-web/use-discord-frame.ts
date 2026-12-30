import type { DiscordShortcut, DiscordWebStatus } from '@relay/shared';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { takeDiscordPick, useDiscordPickTurn } from './discord-pick';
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
  readonly shortcut: DiscordShortcut;
  readonly covered: boolean;
}

export const useDiscordFrame = ({
  client,
  frame,
  shortcut,
  covered,
}: DiscordFrameInput): DiscordFrame => {
  const { id, serverId, channelId } = shortcut;
  const pickTurn = useDiscordPickTurn(id);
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
    show(takeDiscordPick(id));
  }, [client, covered, id, pickTurn, show]);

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
