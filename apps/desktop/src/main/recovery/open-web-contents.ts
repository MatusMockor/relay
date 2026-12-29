import { webContents } from 'electron';

export const isOpenWebContents = (ownerId: string): boolean => {
  const owner = webContents.fromId(Number(ownerId));
  return owner !== undefined && !owner.isDestroyed();
};
