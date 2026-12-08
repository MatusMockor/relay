import { get } from 'node:http';

export type AuthRedirectResult =
  | { readonly type: 'success'; readonly url: string }
  | { readonly type: 'cancel' };

const locationOf = (url: string): Promise<string | null> =>
  new Promise((resolve) => {
    const call = get(url, { agent: false }, (response) => {
      response.resume();
      resolve(response.headers.location ?? null);
    });
    call.on('error', () => {
      resolve(null);
    });
  });

export const followAuthRedirect = async (
  url: string,
  redirectUri: string,
): Promise<AuthRedirectResult> => {
  const location = await locationOf(url);
  if (location === null || !location.startsWith(new URL(redirectUri).protocol)) {
    return { type: 'cancel' };
  }
  return { type: 'success', url: location };
};
