import {
  chatConversationId,
  type ChatConversationId,
  type ChatConnectionId,
  slackConnectionId,
} from '@relay/shared';

export const DEMO_SELF = 'U01SELF';

const ACME: ChatConnectionId = slackConnectionId('T01ACME', DEMO_SELF);
const SEVERKA: ChatConnectionId = slackConnectionId('T02SEVERKA', DEMO_SELF);

const inAcme = (externalId: string): ChatConversationId => chatConversationId(ACME, externalId);
const inSeverka = (externalId: string): ChatConversationId =>
  chatConversationId(SEVERKA, externalId);

export const demoChatIds = {
  acme: ACME,
  severka: SEVERKA,
  general: inAcme('C01GENERAL'),
  releases: inAcme('C02RELEASES'),
  management: inAcme('G01VEDENIE'),
  random: inAcme('C03RANDOM'),
  zuzana: inAcme('D01ZUZANA'),
  trio: inAcme('G02TRIO'),
  web: inSeverka('C11WEB'),
  hiring: inSeverka('G11NABOR'),
  katka: inSeverka('D11KATKA'),
} as const;
