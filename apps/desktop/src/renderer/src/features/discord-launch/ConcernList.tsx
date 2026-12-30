import { SETTING_PLACES } from '@relay/discord-bridge/notices';
import type { DiscordLaunchConcern } from '@relay/shared';
import { PortalLink } from './PortalLink';

const TITLES: Readonly<Record<DiscordLaunchConcern['state'], string>> = {
  wrong: 'Toto treba opraviť. Relay to sám nemení:',
  unverified: 'Toto sa nepodarilo overiť, skontroluj to:',
};

const STATES = ['wrong', 'unverified'] as const;

export interface ConcernListProps {
  readonly applicationId: string;
  readonly concerns: readonly DiscordLaunchConcern[];
}

export function ConcernList({ applicationId, concerns }: ConcernListProps) {
  if (concerns.length === 0) {
    return <p className="dl-ok">Nastavenie aplikácie je v poriadku.</p>;
  }
  return (
    <div className="dl-concerns">
      {STATES.map((state) => {
        const listed = concerns.filter((concern) => concern.state === state);
        return listed.length === 0 ? null : (
          <section key={state}>
            <p>{TITLES[state]}</p>
            <ul>
              {listed.map(({ setting }) => (
                <li key={setting}>{SETTING_PLACES[setting]}</li>
              ))}
            </ul>
          </section>
        );
      })}
      <PortalLink applicationId={applicationId}>Otvoriť aplikáciu v Developer Portáli</PortalLink>
    </div>
  );
}
