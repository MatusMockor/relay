export const safePost = <Message>(
  post: (message: Message) => unknown,
  message: Message,
): boolean => {
  try {
    return post(message) !== false;
  } catch {
    return false;
  }
};
