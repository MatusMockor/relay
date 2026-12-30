export const DISCORD_ATTACHMENT_HOSTS: readonly string[] = [
  'cdn.discordapp.com',
  'media.discordapp.net',
];

export const isDiscordAttachmentUrl = (value: string): boolean => {
  if (!URL.canParse(value)) {
    return false;
  }
  const url = new URL(value);
  return (
    url.protocol === 'https:' &&
    url.port === '' &&
    url.username === '' &&
    url.password === '' &&
    DISCORD_ATTACHMENT_HOSTS.includes(url.hostname)
  );
};
