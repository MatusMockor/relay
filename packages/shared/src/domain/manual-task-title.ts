export const MAX_TASK_TITLE_LENGTH = 500;

const isHighSurrogate = (code: number): boolean => code >= 0xd800 && code <= 0xdbff;

const truncate = (value: string): string => {
  if (value.length <= MAX_TASK_TITLE_LENGTH) {
    return value;
  }
  const cut = value.slice(0, MAX_TASK_TITLE_LENGTH);
  if (isHighSurrogate(cut.charCodeAt(MAX_TASK_TITLE_LENGTH - 1))) {
    return cut.slice(0, -1);
  }
  return cut;
};

export const manualTaskTitle = (
  candidates: readonly (string | undefined)[],
  fallback: string,
): string => {
  const title = candidates
    .map((candidate) => candidate?.trim() ?? '')
    .find((candidate) => candidate !== '');
  return truncate(title ?? fallback).trimEnd();
};
