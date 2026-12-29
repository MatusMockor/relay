export interface SlackNetworkPolicy {
  readonly apiUrl: string;
  isSocketUrl(url: URL): boolean;
  isFileUrl(url: URL): boolean;
  isRedirectUrl(url: URL): boolean;
}

const FILE_HOST = 'files.slack.com';
const SOCKET_HOST_SUFFIX = '.slack.com';

const isPlain = (url: URL, protocol: string): boolean =>
  url.protocol === protocol && url.port === '' && url.username === '' && url.password === '';

export const SLACK_NETWORK_POLICY: SlackNetworkPolicy = {
  apiUrl: 'https://slack.com/api',
  isSocketUrl: (url) => isPlain(url, 'wss:') && url.hostname.endsWith(SOCKET_HOST_SUFFIX),
  isFileUrl: (url) => isPlain(url, 'https:') && url.hostname === FILE_HOST,
  isRedirectUrl: (url) => isPlain(url, 'https:'),
};

export const parseUrl = (value: string, base?: string): URL | null => URL.parse(value, base);
