import type {
  AutomationMatcher,
  Clock,
  ConditionalCredentialVault,
  IdGenerator,
  JiraClassifier,
  MailProviderFactory,
  MailSender,
  MessageParser,
  MessageRepository,
  SplitMatcher,
  ThreadResolver,
} from '@relay/engine';
import {
  DefaultMailProviderFactory,
  MailparserMessageParser,
  MessageRepositoryThreadLookup,
  ReferencesThreadResolver,
  RefreshingOAuthTokenProvider,
  RuleAutomationMatcher,
  RuleJiraClassifier,
  RuleSplitMatcher,
  type ImapResponseLimits,
  SmtpMailSender,
  type TcpOpener,
  type TokenTransport,
} from '@relay/mail-core';
import type { GoogleClientConfigSource } from '../oauth/google-client-config-source';
import { LazyGoogleTokenRefresher } from '../oauth/lazy-google-token-refresher';

export interface MailAdaptersInput {
  readonly vault: ConditionalCredentialVault;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly messages: MessageRepository;
  readonly googleClient: GoogleClientConfigSource;
  readonly tokenTransport: TokenTransport;
  readonly allowPlaintext: boolean;
  readonly openTcp?: TcpOpener;
  readonly imapLimits?: ImapResponseLimits;
  readonly imapCompression?: boolean;
}

export interface MailAdapters {
  readonly mailProviderFactory: MailProviderFactory;
  readonly mailSender: MailSender;
  readonly messageParser: MessageParser;
  readonly threadResolver: ThreadResolver;
  readonly jiraClassifier: JiraClassifier;
  readonly splitMatcher: SplitMatcher;
  readonly automationMatcher: AutomationMatcher;
}

export const createMailAdapters = (input: MailAdaptersInput): MailAdapters => {
  const tokens = new RefreshingOAuthTokenProvider({
    refreshers: {
      gmail: new LazyGoogleTokenRefresher(input.googleClient, input.clock, input.tokenTransport),
    },
    vault: input.vault,
    clock: input.clock,
  });
  return {
    mailProviderFactory: new DefaultMailProviderFactory({
      tokens,
      allowPlaintext: input.allowPlaintext,
      ...(input.imapLimits === undefined ? {} : { imapLimits: input.imapLimits }),
      ...(input.imapCompression === undefined ? {} : { imapCompression: input.imapCompression }),
    }),
    mailSender: new SmtpMailSender({
      tokens,
      allowPlaintext: input.allowPlaintext,
      ...(input.openTcp === undefined ? {} : { openTcp: input.openTcp }),
    }),
    messageParser: new MailparserMessageParser(input.clock),
    threadResolver: new ReferencesThreadResolver(
      new MessageRepositoryThreadLookup(input.messages),
      input.ids,
    ),
    jiraClassifier: new RuleJiraClassifier(),
    splitMatcher: new RuleSplitMatcher(),
    automationMatcher: new RuleAutomationMatcher(),
  };
};
