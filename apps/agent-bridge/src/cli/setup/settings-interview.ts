import type {
  BridgeSetup,
  InspectedApplication,
  SetupDraft,
  StoredSettings,
} from '@relay/discord-bridge';
import type { CliContext } from '../cli-context';
import { chooseOwner } from './choose-owner';
import type { Dialog } from './dialog';
import { FindApplication } from './find-application';
import { tellConcerns } from './setting-notices';
import { overridingNames, refuseOverrides } from './setup-environment';

export interface SettingsInterviewOptions {
  readonly env: CliContext['env'];
  readonly setup: BridgeSetup;
  readonly dialog: Dialog;
  readonly tokenFile: string | null;
}

export interface GatheredSettings {
  readonly draft: SetupDraft;
  readonly application: InspectedApplication;
}

export class SettingsInterview {
  constructor(private readonly options: SettingsInterviewOptions) {}

  async run(): Promise<GatheredSettings | null> {
    const { dialog, env, setup, tokenFile } = this.options;
    refuseOverrides(env);
    const stored = await setup.settings.load();
    this.introduce(stored);
    const found = await new FindApplication(dialog, setup.inspector).find({
      tokenFile,
      storedToken: stored?.botToken ?? null,
    });
    if (found === null) {
      return null;
    }
    const { application, botToken } = found;
    dialog.tell(`Aplikácia: ${application.name}, ID ${application.id}`);
    tellConcerns(dialog, application.id, application.concerns);
    const isSameApplication = stored?.applicationId === application.id;
    const storedOwnerId = isSameApplication ? stored.ownerId : null;
    const ownerId = await chooseOwner(dialog, application.owner, storedOwnerId);
    if (ownerId === null) {
      return null;
    }
    return { application, draft: { applicationId: application.id, ownerId, botToken } };
  }

  private introduce(stored: StoredSettings | null): void {
    const { dialog, setup, env } = this.options;
    const { envFile } = setup.paths;
    dialog.tell(
      stored === null
        ? `Nastavenie služby sa uloží do ${envFile}`
        : `Našlo sa existujúce nastavenie: ${envFile}`,
    );
    const overriding = overridingNames(env);
    if (overriding.length > 0) {
      dialog.tell(
        `[POZOR] Tieto premenné z prostredia majú prednosť pred súborom: ${overriding.join(', ')}`,
      );
    }
  }
}
