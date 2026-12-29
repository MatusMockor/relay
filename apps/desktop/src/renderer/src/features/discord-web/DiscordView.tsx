import { type DiscordShortcut, discordWebUrl } from '@relay/shared';
import { useMemo } from 'react';
import { useAppContext } from '../../data/hooks/services-context';
import { INBOX } from '../../state/folders';
import { selectFolder } from '../mail/navigation';
import { createDiscordWebClient } from './discord-web-client';
import { DiscordInBrowser } from './DiscordInBrowser';
import { DiscordToolbar } from './DiscordToolbar';
import { EmbeddedDiscord } from './EmbeddedDiscord';

const backToRelay = (): void => {
  selectFolder(INBOX);
};

export function DiscordView({ shortcut }: { readonly shortcut: DiscordShortcut }) {
  const { platform } = useAppContext();
  const { bridge } = platform;
  const client = useMemo(() => (bridge === null ? null : createDiscordWebClient(bridge)), [bridge]);
  const openInBrowser = () => {
    platform.openExternal(discordWebUrl(shortcut));
  };
  if (client === null) {
    return (
      <section className="dw" aria-label={`Discord - ${shortcut.label}`}>
        <DiscordToolbar onBack={backToRelay} onOpenInBrowser={openInBrowser} />
        <div className="dw-frame">
          <DiscordInBrowser onOpen={openInBrowser} />
        </div>
      </section>
    );
  }
  return (
    <EmbeddedDiscord
      key={shortcut.id}
      client={client}
      target={shortcut}
      label={shortcut.label}
      onBack={backToRelay}
      onOpenInBrowser={openInBrowser}
    />
  );
}
