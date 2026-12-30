import type { ReactNode } from 'react';
import { SourceLogo } from '../../connect/SourceLogo';
import { matchCount, type ShownMatches } from '../shown-matches';
import type { DiscordHit } from './discord-matches';

export const DISCORD_SECTION = 'Discord';
export const DISCORD_NOTE = 'Správy z Discordu sa tu hľadať nedajú, len skratky a kontroly.';

export interface DiscordSectionProps {
  readonly results: ShownMatches<DiscordHit>;
  readonly renderHit: (hit: DiscordHit) => ReactNode;
}

export function DiscordSection({ results, renderHit }: DiscordSectionProps) {
  if (results.items.length === 0) {
    return null;
  }
  return (
    <div role="group" aria-label={DISCORD_SECTION}>
      <div className="spal-sec">
        <SourceLogo source="discord" size={14} />
        {DISCORD_SECTION}
        <span className="r">{matchCount(results)}</span>
      </div>
      {results.items.map(renderHit)}
    </div>
  );
}
