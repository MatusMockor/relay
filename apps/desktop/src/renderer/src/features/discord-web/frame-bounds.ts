import type { DiscordWebBounds } from '@relay/shared';

export const boundsOf = (rect: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>) => {
  const x = Math.max(0, rect.left);
  const y = Math.max(0, rect.top);
  const bounds: DiscordWebBounds = {
    x,
    y,
    width: Math.max(0, rect.right - x),
    height: Math.max(0, rect.bottom - y),
  };
  return bounds;
};
