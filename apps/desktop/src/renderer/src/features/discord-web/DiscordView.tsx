import { type DiscordWebTarget, discordWebUrl } from '@relay/shared';
import { useMemo } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { INBOX } from '../../state/folders';
import { selectFolder } from '../mail/navigation';
import { createDiscordWebClient } from './discord-web-client';
import { DiscordInBrowser } from './DiscordInBrowser';
import { DiscordToolbar } from './DiscordToolbar';
import { EmbeddedDiscord } from './EmbeddedDiscord';

export interface DiscordShortcutView extends DiscordWebTarget {
  readonly label: string;
}

const backToRelay = (): void => {
  selectFolder(INBOX);
};

export function DiscordView({ shortcut }: { readonly shortcut: DiscordShortcutView }) {
  const { platform } = useAppContext();
  const { bridge } = platform;
  const client = useMemo(() => (bridge === null ? null : createDiscordWebClient(bridge)), [bridge]);
  const openInBrowser = () => {
    platform.openExternal(discordWebUrl(shortcut));
  };
  if (client === null) {
    return (
      <section className="dw" aria-label={`Discord - ${shortcut.label}`}>
        <DiscordToolbar
          label={shortcut.label}
          onBack={backToRelay}
          onOpenInBrowser={openInBrowser}
        />
        <div className="dw-frame">
          <DiscordInBrowser onOpen={openInBrowser} />
        </div>
      </section>
    );
  }
  return (
    <EmbeddedDiscord
      client={client}
      target={shortcut}
      label={shortcut.label}
      onBack={backToRelay}
      onOpenInBrowser={openInBrowser}
    />
  );
}
