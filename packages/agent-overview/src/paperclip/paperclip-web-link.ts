export const webLink = (path: string | null | undefined, webUrl: string | null): string | null => {
  if (webUrl === null || path === null || path === undefined || !path.startsWith('/')) {
    return null;
  }
  if (!URL.canParse(path, webUrl)) {
    return null;
  }
  const url = new URL(path, webUrl);
  return url.origin === new URL(webUrl).origin ? url.toString() : null;
};
