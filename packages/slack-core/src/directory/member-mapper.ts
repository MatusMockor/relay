import type { RemoteChatMember } from '@relay/engine';
import type { SlackUser } from '../api/slack-schemas';
import { httpUrlOrNull } from '../text/http-url';
import type { DirectoryMember } from './slack-directory';

const firstFilled = (values: readonly (string | null | undefined)[]): string | null =>
  values.map((value) => value?.trim() ?? '').find((value) => value !== '') ?? null;

export const toDirectoryMember = (user: SlackUser): DirectoryMember => ({
  id: user.id,
  displayName:
    firstFilled([user.profile?.display_name, user.profile?.real_name, user.real_name, user.name]) ??
    user.id,
  avatarUrl: httpUrlOrNull(user.profile?.image_72 ?? user.profile?.image_192),
  isBot: user.is_bot === true || user.id === 'USLACKBOT',
  handle: user.name ?? null,
});

export const toRemoteMember = ({
  id,
  displayName,
  avatarUrl,
  isBot,
}: DirectoryMember): RemoteChatMember => ({ id, displayName, avatarUrl, isBot });
