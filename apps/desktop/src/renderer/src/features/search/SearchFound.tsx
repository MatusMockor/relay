import type { SearchResult } from '@relay/client';
import type { ChatSearchHit } from '@relay/shared';
import { Fragment, type ReactNode } from 'react';
import { AgentSection } from './agents/AgentSection';
import { OlderWorkOption, OlderWorkSection } from './agents/OlderWorkSection';
import type { WorkMatch } from './agents/work-matches';
import { WorkResultRow } from './agents/WorkResultRow';
import { ChatResultRow } from './chat/ChatResultRow';
import { ChatSection } from './chat/ChatSection';
import { OlderChatSection } from './chat/OlderChatSection';
import { placeKey } from './chat/search-place';
import { WidenOption } from './chat/WidenOption';
import type { DiscordHit } from './discord/discord-matches';
import { DiscordResultRow } from './discord/DiscordResultRow';
import { DiscordSection } from './discord/DiscordSection';
import { LocalSection } from './LocalSection';
import { discordKey, matchKey, messageKey, OLDER_ENTRY, resultKey } from './palette-entries';
import { SearchNotes } from './SearchNotes';
import { SearchResultRow } from './SearchResultRow';
import type { SearchSection } from './section-order';
import { ServerSection } from './ServerSection';
import type { SearchPaletteModel } from './use-search-palette';

export function SearchFound({ model }: { readonly model: SearchPaletteModel }) {
  const { query, places, inMail, results, chat, runs, older, discord, wider } = model;
  const { names } = places;
  const now = new Date();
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
  const row = (key: string) => ({ query, now, ...bind(key) });
  const mailRow = (result: SearchResult) => {
    const key = resultKey(result);
    return <SearchResultRow key={key} result={result} {...row(key)} />;
  };
  const chatRow = (hit: ChatSearchHit) => {
    const key = messageKey(hit);
    const found = names.entries.find(({ conversation }) => conversation.id === hit.conversationId);
    return <ChatResultRow key={key} hit={hit} entry={found} {...row(key)} />;
  };
  const workRow = (match: WorkMatch) => {
    const key = matchKey(match);
    return <WorkResultRow key={key} match={match} {...row(key)} />;
  };
  const discordRow = (hit: DiscordHit) => {
    const key = discordKey(hit);
    return <DiscordResultRow key={key} hit={hit} {...row(key)} />;
  };
  const sections: Readonly<Record<SearchSection, ReactNode>> = {
    chat: <ChatSection query={query} results={chat} renderHit={chatRow} />,
    agents: <AgentSection results={runs} renderMatch={workRow} />,
    discord: <DiscordSection results={discord} renderHit={discordRow} />,
    mail: inMail ? <LocalSection query={query} results={results} renderRow={mailRow} /> : null,
    olderChat: <OlderChatSection results={chat} renderHit={chatRow} />,
    olderMail: inMail ? (
      <ServerSection state={results.serverState} results={results.server} renderRow={mailRow} />
    ) : null,
    olderAgents: <OlderWorkSection query={query} older={older} renderMatch={workRow} />,
  };
  return (
    <>
      {model.order.map((section) => (
        <Fragment key={section}>{sections[section]}</Fragment>
      ))}
      <SearchNotes model={model} />
      {model.offersOlder ? (
        <OlderWorkOption sources={older.offered} {...bind(OLDER_ENTRY.key)} />
      ) : null}
      {wider === null ? null : (
        <WidenOption place={wider} names={names} {...bind(`widen:${placeKey(wider)}`)} />
      )}
    </>
  );
}
