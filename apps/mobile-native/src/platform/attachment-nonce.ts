let sequence = 0;

export const attachmentNonce = (): string => {
  sequence += 1;
  const random = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}-${sequence.toString(36)}-${random}`;
};
