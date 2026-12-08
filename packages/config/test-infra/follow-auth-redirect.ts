export type AuthRedirectResult =
  | { readonly type: 'success'; readonly url: string }
  | { readonly type: 'cancel' };

export const followAuthRedirect = async (
  url: string,
  redirectUri: string,
): Promise<AuthRedirectResult> => {
  const response = await fetch(url, { redirect: 'manual' });
  await response.body?.cancel();
  const location = response.headers.get('location');
  if (location === null || !location.startsWith(new URL(redirectUri).protocol)) {
    return { type: 'cancel' };
  }
  return { type: 'success', url: location };
};
