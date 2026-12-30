import type { ChatProviderKind } from '@relay/shared';

const PROVIDER_IMAGE_HOSTS: Readonly<Record<ChatProviderKind, readonly string[]>> = {
  slack: ['slack-edge.com', 'slack.com', 'slack-imgs.com', 'gravatar.com'],
};

const httpsUrl = (url: string): URL | null => {
  if (!URL.canParse(url)) {
    return null;
  }
  const parsed = new URL(url);
  return parsed.protocol === 'https:' ? parsed : null;
};

const isWithin = (host: string, domain: string): boolean =>
  host === domain || host.endsWith(`.${domain}`);

export const safeImageUrl = (url: string): string | null => httpsUrl(url)?.href ?? null;

export const providerImageUrl = (provider: ChatProviderKind, url: string): string | null => {
  const parsed = httpsUrl(url);
  if (parsed === null) {
    return null;
  }
  const trusted = PROVIDER_IMAGE_HOSTS[provider].some((host) => isWithin(parsed.hostname, host));
  return trusted ? parsed.href : null;
};
