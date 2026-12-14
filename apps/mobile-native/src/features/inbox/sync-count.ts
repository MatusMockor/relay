import type { SyncCounts } from './first-sync';

const groupThousands = (value: number): string =>
  String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export const syncCountText = ({ processed, total }: SyncCounts): string =>
  `Stiahnuté ${groupThousands(processed)} z ${groupThousands(total)}`;
