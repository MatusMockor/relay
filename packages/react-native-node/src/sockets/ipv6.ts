const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const HEX_GROUP = /^[0-9a-f]{1,4}$/i;
const ZONE = /^[\w.-]+$/;
const GROUPS = 8;

export const isIPv4Literal = (input: string): boolean => IPV4.test(input);

const groupCount = (groups: readonly string[]): number | undefined => {
  const last = groups.at(-1) ?? '';
  const ipv4Tail = last.includes('.');
  if (ipv4Tail && !isIPv4Literal(last)) {
    return undefined;
  }
  const hexGroups = ipv4Tail ? groups.slice(0, -1) : groups;
  if (!hexGroups.every((group) => HEX_GROUP.test(group))) {
    return undefined;
  }
  return hexGroups.length + (ipv4Tail ? 2 : 0);
};

const splitGroups = (part: string): string[] => (part === '' ? [] : part.split(':'));

const isAddress = (address: string): boolean => {
  const halves = address.split('::');
  if (halves.length > 2) {
    return false;
  }
  if (halves.length === 1) {
    return groupCount(splitGroups(address)) === GROUPS;
  }
  const [head = '', tail = ''] = halves;
  if (head.includes('.')) {
    return false;
  }
  const headCount = groupCount(splitGroups(head));
  const tailCount = groupCount(splitGroups(tail));
  return headCount !== undefined && tailCount !== undefined && headCount + tailCount < GROUPS;
};

export const isIPv6Literal = (input: string): boolean => {
  const [address = '', zone, extra] = input.split('%');
  if (extra !== undefined || (zone !== undefined && !ZONE.test(zone))) {
    return false;
  }
  return address.includes(':') && isAddress(address);
};
