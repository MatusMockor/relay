export const meaningOf = (act: string, ...subject: readonly unknown[]): string =>
  JSON.stringify([act, ...subject]);
