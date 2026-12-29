import { isAbsolute } from 'node:path';
import { parseBotToken, requireBotToken } from '../../config/bot-token';
import { ConfigurationError } from '../../config/configuration-error';
import { readPrivateFile } from '../../secrets/private-file';
import type { ApplicationInspector, InspectedApplication } from '../../setup';
import type { Dialog } from './dialog';
import { PORTAL_URL, describeInspectionFailure } from './setting-notices';

export interface FoundApplication {
  readonly botToken: string;
  readonly application: InspectedApplication;
}

export interface TokenSources {
  readonly tokenFile: string | null;
  readonly storedToken: string | null;
}

type Attempt =
  | { readonly status: 'found'; readonly found: FoundApplication }
  | { readonly status: 'refused' | 'failed' };

const TOKEN_HELP = [
  `Token nájdeš v ${PORTAL_URL}: tvoja aplikácia > Bot > Reset Token.`,
  'Aplikáciu ešte nemáš? Vytvor ju tam cez New Application, iba pre túto službu.',
].join('\n');

export class FindApplication {
  constructor(
    private readonly dialog: Dialog,
    private readonly inspector: ApplicationInspector,
  ) {}

  async find({ tokenFile, storedToken }: TokenSources): Promise<FoundApplication | null> {
    if (tokenFile !== null) {
      return this.fromFile(tokenFile);
    }
    if (storedToken === null || !(await this.dialog.confirm('Použiť uložený token bota?', true))) {
      return this.fromInput();
    }
    const attempt = await this.inspect(storedToken);
    if (attempt.status === 'refused') {
      return this.fromInput();
    }
    return attempt.status === 'found' ? attempt.found : null;
  }

  private async fromFile(path: string): Promise<FoundApplication | null> {
    if (!isAbsolute(path)) {
      throw new ConfigurationError('--token-file: zadaj celú cestu k súboru s tokenom.');
    }
    const content = await readPrivateFile(path);
    if (content === null) {
      throw new ConfigurationError(`--token-file: súbor ${path} neexistuje.`);
    }
    const attempt = await this.inspect(requireBotToken(content));
    return attempt.status === 'found' ? attempt.found : null;
  }

  private async fromInput(): Promise<FoundApplication | null> {
    this.dialog.tell(TOKEN_HELP);
    for (let count = 0; count < this.dialog.maxAttempts; count += 1) {
      const attempt = await this.inspect(
        parseBotToken(await this.dialog.askSecret('Token bota (nezobrazí sa): ')),
      );
      if (attempt.status === 'found') {
        return attempt.found;
      }
      if (attempt.status === 'failed') {
        return null;
      }
    }
    return null;
  }

  private async inspect(botToken: string | null): Promise<Attempt> {
    if (botToken === null) {
      this.dialog.tell('Token je prázdny alebo obsahuje medzery či iné nepovolené znaky.');
      return { status: 'refused' };
    }
    const inspection = await this.inspector.inspect(botToken);
    if (inspection.status === 'found') {
      return { status: 'found', found: { botToken, application: inspection.application } };
    }
    this.dialog.tell(describeInspectionFailure(inspection.status));
    return { status: inspection.status === 'invalid-token' ? 'refused' : 'failed' };
  }
}
