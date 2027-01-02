const CODE_LIMIT = 200;

export const codeOf = (identifier: string | null | undefined): string | null =>
  identifier?.trim().slice(0, CODE_LIMIT) || null;
