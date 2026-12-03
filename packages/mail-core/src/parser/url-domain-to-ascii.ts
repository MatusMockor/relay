export type HostnameUrlConstructor = new (input: string) => { hostname: string };

const resolveHost = (Url: HostnameUrlConstructor, base: string, domain: string): string => {
  const url = new Url(`ws://${base}`);
  url.hostname = domain;
  return url.hostname;
};

export const createUrlDomainToAscii =
  (Url: HostnameUrlConstructor) =>
  (domain: string): string => {
    const host = resolveHost(Url, 'a', domain);
    return host === resolveHost(Url, 'b', domain) ? host : '';
  };
