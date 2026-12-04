export const safePost = <Message>(post: (message: Message) => void, message: Message): boolean => {
  try {
    post(message);
    return true;
  } catch {
    return false;
  }
};
