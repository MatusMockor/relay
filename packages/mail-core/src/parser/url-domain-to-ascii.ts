const resolveHost = (base: string, domain: string): string => {
  const url = new URL(`ws://${base}`);
  url.hostname = domain;
  return url.hostname;
};

export const urlDomainToAscii = (domain: string): string => {
  const host = resolveHost('a', domain);
  return host === resolveHost('b', domain) ? host : '';
};
