import { ApplicationIntegrationType } from '@discordjs/core';
import type { InteractionEnvelope } from './interaction-schema';

export type AccessRefusal = 'application' | 'user' | 'installation';

export interface AccessPolicy {
  applicationId: string;
  ownerId: string;
}

const INSTALLING_USER = String(ApplicationIntegrationType.UserInstall);

export const invokingUserId = ({ member, user }: InteractionEnvelope): string | null =>
  member?.user?.id ?? user?.id ?? null;

export const refuseAccess = (
  interaction: InteractionEnvelope,
  { applicationId, ownerId }: AccessPolicy,
): AccessRefusal | null => {
  if (interaction.application_id !== applicationId) {
    return 'application';
  }
  if (invokingUserId(interaction) !== ownerId) {
    return 'user';
  }
  if (interaction.authorizing_integration_owners?.[INSTALLING_USER] !== ownerId) {
    return 'installation';
  }
  return null;
};
