import {
  type DiscordLaunchChange,
  type DiscordLaunchFound,
  type DiscordLaunchOwner,
  type DiscordLaunchVerification,
  DiscordUserIdSchema,
} from '@relay/shared';

type VerifyFailure = Extract<DiscordLaunchVerification, { readonly status: 'failed' }>['reason'];

export interface PendingReplacement {
  readonly ownerId: string | null;
  readonly changes: readonly DiscordLaunchChange[];
}

export const VERIFY_FAILURES: Readonly<Record<VerifyFailure, string>> = {
  'invalid-token':
    'Discord token odmietol. V Developer Portáli vytvor nový v časti Bot > Reset Token.',
  unreachable: 'Discord neodpovedá. Skontroluj pripojenie na internet a skús to znova.',
  'unexpected-response':
    'Discord odpovedal nečakane, údaje aplikácie sa nedajú overiť. Skús to neskôr.',
};

export const ownerText = (owner: DiscordLaunchOwner): string => {
  if (owner.kind === 'user') {
    return owner.name;
  }
  return owner.kind === 'team' ? `Tím ${owner.name}` : 'Discord ho neuviedol';
};

export const needsOwner = ({ knownOwnerId, owner, source }: DiscordLaunchFound): boolean =>
  source !== 'saved' || (owner.kind === 'user' && owner.id !== knownOwnerId);

export const STARTS_EMPTY =
  'História a predvolený model z terminálu sa neprenesú, lebo patria inej aplikácii alebo inému vlastníkovi. Relay začne s prázdnou históriou.';

export const leavesHistory = (
  { historyOwnerId, owner, source }: DiscordLaunchFound,
  entered: string,
): boolean => {
  if (source !== 'terminal') {
    return false;
  }
  if (historyOwnerId === null) {
    return true;
  }
  const next = owner.kind === 'user' ? owner.id : DiscordUserIdSchema.safeParse(entered).data;
  return next !== undefined && next !== historyOwnerId;
};

const describeChange = (change: DiscordLaunchChange): string => {
  if (change.kind === 'token') {
    return 'Token bota: nový';
  }
  return `${change.name}: ${change.before ?? 'nenastavené'} → ${change.after}`;
};

const NEW_IDENTITY =
  ' Služba sa vypne, do T3 Code sa prihlásiš znova a doterajšia história sa neprenesie.';

export const replacementText = ({ changes }: PendingReplacement): string => {
  const isNewIdentity = changes.some(({ kind }) => kind === 'value');
  const text = `Doterajšie nastavenie sa nahradí. ${changes.map(describeChange).join(', ')}.`;
  return isNewIdentity ? `${text}${NEW_IDENTITY}` : text;
};
