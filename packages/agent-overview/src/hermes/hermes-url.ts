import { withoutTrailingSlash } from '../core/url-segment';

export const hermesUrl = (baseUrl: string, path: string): URL =>
  new URL(`${withoutTrailingSlash(baseUrl)}${path}`);
