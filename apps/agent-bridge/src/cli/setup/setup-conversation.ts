import { type Environment, loadEnvironment } from '../../config/env-file';
import { isSameFile } from '../../secrets/file-access';
import { PartialWriteError } from '../../secrets/private-file-set';
import type { BridgeSetup } from '../../setup';
import { type CliContext, ExitCode } from '../cli-context';
import { SecretInputCancelledError } from '../read-secret';
import type { Dialog } from './dialog';
import { interruptible } from './interruption';
import { type StepsResult, runSteps, skipSteps } from './run-steps';
import { type GatheredSettings, SettingsInterview } from './settings-interview';
import { setupSteps } from './setup-steps';
import { StoreSettings } from './store-settings';
import { describeSummary, launcherFor } from './summary';

export interface SetupConversationOptions {
  readonly context: CliContext;
  readonly setup: BridgeSetup;
  readonly dialog: Dialog;
  readonly tokenFile: string | null;
  readonly offersSteps: boolean;
}

interface StoredOutcome {
  readonly gathered: GatheredSettings;
  readonly wasInterrupted: boolean;
}

export class SetupConversation {
  constructor(private readonly options: SetupConversationOptions) {}

  async run(): Promise<ExitCode> {
    const outcome = await this.configure();
    return typeof outcome === 'number' ? outcome : this.finish(outcome);
  }

  private async configure(): Promise<StoredOutcome | ExitCode> {
    const { context, dialog, setup, tokenFile } = this.options;
    const { signals, env } = context;
    try {
      const interview = new SettingsInterview({ env, setup, dialog, tokenFile });
      const gathered = await interruptible(signals, () => interview.run());
      if (gathered === null) {
        return this.withoutChange(ExitCode.failed);
      }
      const store = new StoreSettings({ dialog, saver: setup.saver, signals });
      const { isStored, wasInterrupted } = await store.store(gathered.draft);
      return isStored ? { gathered, wasInterrupted } : this.withoutChange(ExitCode.cancelled);
    } catch (error) {
      if (error instanceof SecretInputCancelledError) {
        dialog.tell('');
      }
      if (!(error instanceof PartialWriteError)) {
        this.withoutChange(ExitCode.failed);
      }
      throw error;
    }
  }

  private withoutChange(exitCode: ExitCode): ExitCode {
    this.options.dialog.tell('Setup sa nedokončil, nastavenie ostalo bez zmeny.');
    return exitCode;
  }

  private async finish({ gathered, wasInterrupted }: StoredOutcome): Promise<ExitCode> {
    const { context, dialog, setup } = this.options;
    const env = await loadEnvironment({
      ...context.env,
      AGENT_BRIDGE_ENV_FILE: setup.paths.envFile,
    });
    await this.mentionSpareToken(env);
    const { application, draft } = gathered;
    const launcher = launcherFor(setup.paths);
    const stepContext = { ...context, env };
    const steps = setupSteps({ context: stepContext, dialog, application, launcher });
    const result: StepsResult =
      wasInterrupted || !this.options.offersSteps
        ? { reports: skipSteps(steps), wasInterrupted }
        : await runSteps(steps, stepContext);
    dialog.tell(
      describeSummary({
        application,
        ownerId: draft.ownerId,
        envFile: setup.paths.envFile,
        dataDir: env['AGENT_BRIDGE_DATA_DIR'] ?? setup.paths.dataDir,
        reports: result.reports,
        launcher,
      }),
    );
    return result.wasInterrupted ? ExitCode.cancelled : ExitCode.ok;
  }

  private async mentionSpareToken(env: Environment): Promise<void> {
    const { dialog, tokenFile } = this.options;
    const usedFile = env['DISCORD_BOT_TOKEN_FILE'] ?? '';
    if (tokenFile === null || (await isSameFile(usedFile, tokenFile))) {
      return;
    }
    dialog.tell(`Token má služba vo vlastnom nastavení, súbor ${tokenFile} môžeš zmazať.`);
  }
}
