const encodedPath = (path: string): string =>
  path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

export const fileUriOf = (root: string, relativePath: string): string =>
  `file://${encodedPath(root.replace(/\/+$/, ''))}/${encodedPath(relativePath)}`;
