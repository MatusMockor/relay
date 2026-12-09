import type { EngineDeps } from '../../engine-deps';
import { AccountAttachmentRelease } from '../attachments/account-attachment-release';
import type { AttachmentSweeper } from '../attachments/attachment-sweeper';
import type { EngineEvents } from '../shared/engine-events';
import type { LingeringSessions } from '../shared/lingering-sessions';
import type { ExclusiveAccountRuns } from '../sync/account-run-queue';
import { AccountRegistration } from './account-registration';
import { AccountService } from './account-service';
import { AccountUpdater } from './account-updater';
import { ConnectionTester } from './connection-tester';
import { PrimaryAccountPublisher } from './primary-account-publisher';

export const createAccountService = (
  deps: EngineDeps,
  shared: {
    readonly events: EngineEvents;
    readonly attachmentSweeper: AttachmentSweeper;
    readonly readSessions: LingeringSessions;
    readonly runs: ExclusiveAccountRuns;
  },
): AccountService => {
  const { repositories, credentialVault: vault, clock, idGenerator: ids, logger } = deps;
  const tester = new ConnectionTester(deps.mailProviderFactory, deps.mailSender);
  return new AccountService({
    accounts: repositories.accounts,
    mailboxes: repositories.mailboxes,
    vault,
    registration: new AccountRegistration({
      accounts: repositories.accounts,
      vault,
      tester,
      clock,
      ids,
    }),
    updater: new AccountUpdater(repositories.accounts, vault, tester, shared.runs, ids),
    primary: new PrimaryAccountPublisher(repositories.accounts, shared.events),
    tester,
    attachments: new AccountAttachmentRelease(
      repositories.drafts,
      shared.attachmentSweeper,
      logger,
    ),
    events: shared.events,
    readSessions: shared.readSessions,
    logger,
  });
};
