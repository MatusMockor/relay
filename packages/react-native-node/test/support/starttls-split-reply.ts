const PAUSE_BETWEEN_PARTS_MS = 20;
const PARTS = 3;

const partsOf = (text: string): string[] => {
  const step = Math.ceil(text.length / PARTS);
  return Array.from({ length: PARTS }, (_, index) =>
    text.slice(index * step, (index + 1) * step),
  ).filter((part) => part.length > 0);
};

export interface SplitReplySocket {
  readonly destroyed: boolean;
  setNoDelay(noDelay: boolean): unknown;
  write(text: string): unknown;
}

export const writeSplitReply = (
  socket: SplitReplySocket,
  text: string,
  written: () => void,
): void => {
  const parts = partsOf(text);
  socket.setNoDelay(true);
  const writeFrom = (index: number): void => {
    if (socket.destroyed) {
      return;
    }
    socket.write(parts[index] ?? '');
    if (index >= parts.length - 1) {
      written();
      return;
    }
    setTimeout(() => {
      writeFrom(index + 1);
    }, PAUSE_BETWEEN_PARTS_MS);
  };
  writeFrom(0);
};
