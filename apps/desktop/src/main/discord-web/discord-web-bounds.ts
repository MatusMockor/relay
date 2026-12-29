import type { DiscordWebBounds } from '@relay/shared/ipc';

export const toViewBounds = (bounds: DiscordWebBounds, zoomFactor: number): DiscordWebBounds => {
  const x = Math.ceil(bounds.x * zoomFactor);
  const y = Math.ceil(bounds.y * zoomFactor);
  const right = Math.floor((bounds.x + bounds.width) * zoomFactor);
  const bottom = Math.floor((bounds.y + bounds.height) * zoomFactor);
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
};
