const MAX_MESSAGE_CHARS = 2_000;

export const shortenMessage = (message: string): string => message.slice(0, MAX_MESSAGE_CHARS);
