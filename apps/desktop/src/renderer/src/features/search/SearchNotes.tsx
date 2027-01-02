import { DISCORD_ERROR_NOTE, DISCORD_NOTE } from './discord/DiscordSection';
import type { SearchPaletteModel } from './use-search-palette';

export const MAIL_FILTERS_NOTE =
  'Filtre platia len pre poštu, ostatné zdroje s nimi neprehľadávam.';

export function SearchNotes({ model }: { readonly model: SearchPaletteModel }) {
  const { query, places, inMail, chat, runs, older, discord, entries, mailOnlyFilters } = model;
  const silent =
    !inMail && chat.storedStatus === 'idle' && runs.status !== 'pending' && !older.asked;
  const nothing = entries.every(({ kind }) => kind === 'older' || kind === 'widen');
  const discordSearched = places.place.kind === 'everything' && places.sources.discord;
  return (
    <>
      {silent && nothing ? <div className="pal-empty">{`Nič pre „${query.trim()}“.`}</div> : null}
      {discord.checksFailed ? (
        <div className="spal-note" role="status">
          {DISCORD_ERROR_NOTE}
        </div>
      ) : null}
      {mailOnlyFilters ? <div className="spal-note quiet">{MAIL_FILTERS_NOTE}</div> : null}
      {discordSearched && !mailOnlyFilters ? (
        <div className="spal-note quiet">{DISCORD_NOTE}</div>
      ) : null}
    </>
  );
}
