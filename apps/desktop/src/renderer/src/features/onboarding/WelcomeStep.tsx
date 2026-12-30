import { Icon } from '@relay/ui';
import { useState } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { OnboardingFrame } from './OnboardingFrame';

export function WelcomeStep() {
  const { session, platform } = useAppContext();
  const [leaving, setLeaving] = useState(false);
  return (
    <OnboardingFrame
      title="Vitaj v Relay"
      lead="Správy, agenti a pošta na jednom mieste. Vyber si, ako chceš začať. Rozhodnutie môžeš neskôr zmeniť v Nastaveniach."
    >
      <div className="paths">
        <button
          type="button"
          className="path"
          disabled={leaving}
          onClick={() => {
            setLeaving(true);
            session.continueOffline().catch(() => {
              setLeaving(false);
            });
          }}
        >
          <span className="pic">
            <Icon name="device" />
          </span>
          <span>
            <b>Pokračovať bez účtu</b>
            <span>
              {platform.kind === 'electron'
                ? 'Všetko beží na tomto počítači. Potom si vyberieš zdroje, pošta nie je povinná.'
                : 'V prehliadači sa otvorí ukážka s ukážkovými dátami.'}
            </span>
          </span>
          <Icon name="forward" />
        </button>
        <button
          type="button"
          className="path"
          disabled={leaving}
          onClick={() => {
            session.goTo('server', null);
          }}
        >
          <span className="pic">
            <Icon name="server" />
          </span>
          <span>
            <b>Pripojiť k serveru</b>
            <span>
              Pošta sa synchronizuje 24/7 na viac zariadení a AI beží na serveri. Slack tu
              nefunguje.
            </span>
          </span>
          <Icon name="forward" />
        </button>
      </div>
    </OnboardingFrame>
  );
}
