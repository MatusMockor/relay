import { useAccounts } from '@relay/client/react';
import type { AgentSourceSnapshot, SourceKey } from '@relay/shared';
import { useSourceVisible } from '../../data/hooks/use-source-visibility';
import { SOURCE_NAME } from '../agents/source-meta';
import { openSourceSettings } from '../connect/source-connection';
import { useSourceReports } from '../connect/source-reports';
import type { NextList } from './use-next-list';

export interface NextNotice {
  readonly key: string;
  readonly text: string;
  readonly action: { readonly label: string; readonly run: () => void } | null;
}

const RETRY = 'Skúsiť znova';

export const SLACK_LOCAL_ONLY = 'Slack funguje len v lokálnom režime.';

const settings = (source: SourceKey, label: string): NextNotice['action'] => ({
  label,
  run: () => {
    openSourceSettings(source);
  },
});

const agentNotice = (
  { source, status }: AgentSourceSnapshot,
  refresh: () => void,
): NextNotice[] => {
  const name = SOURCE_NAME[source];
  if (status === 'offline') {
    return [{ key: source, text: `${name} neodpovedá.`, action: { label: RETRY, run: refresh } }];
  }
  return status === 'signInRequired'
    ? [
        {
          key: source,
          text: `${name}: treba sa znova prihlásiť.`,
          action: settings(source, 'Prihlásiť'),
        },
      ]
    : [];
};

export const useNextNotices = (list: NextList, refresh: () => void): readonly NextNotice[] => {
  const { messages, agents, mail } = list;
  const reports = useSourceReports();
  const { refetch: readAccounts } = useAccounts();
  const slackLocalOnly = reports.slack === 'unavailable';
  const slackVisible = useSourceVisible('slack');
  const mailVisible = useSourceVisible('mail');
  const broken = new Map(
    messages.connections
      .filter(({ status }) => status === 'error')
      .map((connection) => [connection.id, connection.workspaceName]),
  );
  const failed = [
    { key: 'slack', source: messages, text: 'Slack sa nepodarilo načítať.' },
    { key: 'agents', source: agents, text: 'Agentov sa nepodarilo načítať.' },
    { key: 'mail', source: mail, text: 'Poštu sa nepodarilo načítať.' },
  ].filter(({ source }) => source.status === 'failed');
  const accountsUnknown = mailVisible && reports.mail === 'failed' && mail.status !== 'failed';
  return [
    ...(accountsUnknown
      ? [
          {
            key: 'accounts',
            text: 'Účty pošty sa nepodarilo načítať.',
            action: { label: RETRY, run: () => void readAccounts() },
          },
        ]
      : []),
    ...failed.map(({ key, source, text }) => ({
      key,
      text,
      action: { label: RETRY, run: source.retry },
    })),
    ...[...broken].map(([id, workspace]) => ({
      key: id,
      text: `Slack ${workspace} nie je pripojený.`,
      action: settings('slack', 'Nastaviť'),
    })),
    ...agents.overview.flatMap((snapshot) => agentNotice(snapshot, refresh)),
    ...(slackLocalOnly && slackVisible
      ? [{ key: 'slack-local', text: SLACK_LOCAL_ONLY, action: null }]
      : []),
  ];
};
