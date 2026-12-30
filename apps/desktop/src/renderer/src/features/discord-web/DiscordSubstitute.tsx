import { Button, Icon } from '@relay/ui';
import type { DiscordFrameStatus } from './use-discord-frame';

interface SubstituteCopy {
  readonly title: string;
  readonly text: string;
}

const COPY: Readonly<Record<DiscordFrameStatus, SubstituteCopy>> = {
  opening: { title: 'Discord sa otvára', text: 'Stránka sa práve načítava.' },
  ready: {
    title: 'Discord je na chvíľu skrytý',
    text: 'Zobrazí sa znova, keď zavrieš otvorené okno. Ak ostane skrytý, načítaj ho znova.',
  },
  failed: {
    title: 'Discord sa nepodarilo načítať',
    text: 'Skontroluj pripojenie na internet a skús to znova.',
  },
  inactive: { title: 'Discord je skrytý', text: 'Zobrazíš ho cez Spravovať zdroje.' },
};

export function DiscordSubstitute({
  status,
  onRetry,
}: {
  readonly status: DiscordFrameStatus;
  readonly onRetry: () => void;
}) {
  const copy = COPY[status];
  return (
    <div className="zero small">
      <div className="zero-in" role={status === 'failed' ? 'alert' : undefined}>
        <span className="zero-ic" aria-hidden="true">
          <Icon name={status === 'failed' ? 'warning' : 'panelRight'} size={18} />
        </span>
        <h2>{copy.title}</h2>
        <p>{copy.text}</p>
        {status === 'failed' ? (
          <div className="go">
            <Button variant="primary" onClick={onRetry}>
              Skúsiť znova
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
