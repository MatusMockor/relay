export const safeImageUrl = (url: string): string | null => {
  if (!URL.canParse(url)) {
    return null;
  }
  const parsed = new URL(url);
  return parsed.protocol === 'https:' ? parsed.href : null;
};
