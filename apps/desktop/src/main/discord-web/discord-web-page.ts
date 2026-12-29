import { type DiscordWebStatus, type DiscordWebTarget, discordWebUrl } from '@relay/shared/ipc';
import type { DiscordWebContents, DiscordWebView } from './discord-web-ports';

const LOAD_SUPERSEDED = 'ERR_ABORTED';

const isSuperseded = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === LOAD_SUPERSEDED;

interface PageLoad {
  readonly url: string;
  readonly status: Promise<DiscordWebStatus>;
}

export class DiscordWebPage<View extends DiscordWebView> {
  private readonly contents: DiscordWebContents;
  private current: PageLoad | null = null;

  constructor(readonly view: View) {
    this.contents = view.webContents;
  }

  open(target: DiscordWebTarget, reload: boolean): Promise<DiscordWebStatus> {
    const url = discordWebUrl(target);
    if (!reload && this.current?.url === url) {
      return this.current.status;
    }
    const load: PageLoad = {
      url,
      status: this.contents.loadURL(url).then(
        () => 'ready',
        (error: unknown) => this.settleFailure(load, error),
      ),
    };
    this.current = load;
    return load.status;
  }

  reset(): void {
    this.current = null;
  }

  isFocused(): boolean {
    return !this.contents.isDestroyed() && this.contents.isFocused();
  }

  close(): Promise<void> {
    if (this.contents.isDestroyed()) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.contents.once('destroyed', resolve);
      this.contents.close();
    });
  }

  private settleFailure(load: PageLoad, error: unknown): DiscordWebStatus {
    if (isSuperseded(error)) {
      return 'ready';
    }
    if (this.current === load) {
      this.current = null;
    }
    return 'failed';
  }
}
