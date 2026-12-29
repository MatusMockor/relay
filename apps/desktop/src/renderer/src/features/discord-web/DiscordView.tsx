import type { DiscordShortcut } from '@relay/shared';
import { SourcePlaceholder } from '../sources/SourcePlaceholder';

export interface DiscordViewProps {
  readonly shortcut: DiscordShortcut;
}

export function DiscordView({ shortcut }: DiscordViewProps) {
  return <SourcePlaceholder icon="people" title={shortcut.label} text="Discord sa zobrazí tu." />;
}
