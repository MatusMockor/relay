import type { SearchResult } from '@relay/client';
import type { ChatSearchHit } from '@relay/shared';
import { ChatResultRow } from './chat/ChatResultRow';
import { ChatSection } from './chat/ChatSection';
import { OlderChatSection } from './chat/OlderChatSection';
import { hasMailFilters, placeKey, searchesMail } from './chat/search-place';
import { WidenOption } from './chat/WidenOption';
import { LocalSection } from './LocalSection';
import { messageKey, resultKey } from './palette-entries';
import { SearchResultRow } from './SearchResultRow';
import { ServerSection } from './ServerSection';
import type { SearchPaletteModel } from './use-search-palette';

export const MAIL_FILTERS_NOTE = 'Filtre platia len pre poštu, Slack s nimi neprehľadávam.';

export function SearchFound({ model }: { readonly model: SearchPaletteModel }) {
  const { query, places, results, chat, wider } = model;
  const { place, names } = places;
  const now = new Date();
  const inMail = searchesMail(place);
  const bind = (key: string) => {
    const entry = model.entries.find((item) => item.key === key);
    return {
      id: entry === undefined ? '' : model.optionId(entry),
      active: entry !== undefined && entry === model.active,
      onHover: () => {
        if (entry !== undefined) {
          model.hover(entry);
        }
      },
      onPick: () => {
        model.pick(entry);
      },
    };
  };
  const mailRow = (result: SearchResult) => {
    const key = resultKey(result);
    return <SearchResultRow key={key} result={result} query={query} now={now} {...bind(key)} />;
  };
  const chatRow = (hit: ChatSearchHit) => {
    const key = messageKey(hit);
    const found = names.entries.find(({ conversation }) => conversation.id === hit.conversationId);
    return (
      <ChatResultRow key={key} hit={hit} entry={found} query={query} now={now} {...bind(key)} />
    );
  };
  return (
    <>
      {inMail ? <LocalSection query={query} results={results} renderRow={mailRow} /> : null}
      <ChatSection query={query} results={chat} renderHit={chatRow} />
      {inMail ? (
        <ServerSection state={results.serverState} results={results.server} renderRow={mailRow} />
      ) : null}
      <OlderChatSection results={chat} renderHit={chatRow} />
      {place.kind === 'everything' && hasMailFilters(model.filters) ? (
        <div className="spal-note quiet">{MAIL_FILTERS_NOTE}</div>
      ) : null}
      {wider === null ? null : (
        <WidenOption place={wider} names={names} {...bind(`widen:${placeKey(wider)}`)} />
      )}
    </>
  );
}
