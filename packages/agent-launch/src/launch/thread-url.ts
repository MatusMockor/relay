const HOSTED_APP_ORIGIN = 'https://app.t3.codes';

const segment = (id: string): string =>
  encodeURIComponent(id).replace(
    /[.!~*'()]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

export const threadUrl = (environmentId: string, threadId: string): string =>
  `${HOSTED_APP_ORIGIN}/threads/${segment(environmentId)}/${segment(threadId)}`;
