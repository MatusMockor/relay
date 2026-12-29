import { type Session, session, WebContentsView } from 'electron';
import { guardDiscordPermissions } from './discord-web-permissions';
import type { DiscordWebAccess, DiscordWebProfile } from './discord-web-ports';

const PARTITION = 'persist:discord-web';

export class ElectronDiscordWebProfile implements DiscordWebProfile<WebContentsView> {
  private session: Session | null = null;

  constructor(private readonly access: Pick<DiscordWebAccess, 'notificationsEnabled'>) {}

  createView(): WebContentsView {
    return new WebContentsView({
      webPreferences: {
        session: this.guardedSession(),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        nodeIntegrationInWorker: false,
        nodeIntegrationInSubFrames: false,
        webSecurity: true,
        webviewTag: false,
        allowRunningInsecureContent: false,
        spellcheck: true,
      },
    });
  }

  async clear(): Promise<void> {
    const profile = this.guardedSession();
    await profile.closeAllConnections();
    await profile.clearData();
    await profile.clearAuthCache();
  }

  private guardedSession(): Session {
    if (this.session !== null) {
      return this.session;
    }
    const profile = session.fromPartition(PARTITION);
    guardDiscordPermissions(profile, () => this.access.notificationsEnabled());
    this.session = profile;
    return profile;
  }
}
