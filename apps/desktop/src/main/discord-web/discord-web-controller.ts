import { ForbiddenError } from '@relay/engine';
import type { UrlOpener } from '@relay/local-runtime';
import type { DiscordWebBounds, DiscordWebShowRequest, DiscordWebStatus } from '@relay/shared/ipc';
import { toViewBounds } from './discord-web-bounds';
import { routeDiscordNavigation } from './discord-web-navigation';
import { DiscordWebPage } from './discord-web-page';
import type {
  DiscordWebAccess,
  DiscordWebHost,
  DiscordWebProfile,
  DiscordWebView,
} from './discord-web-ports';

export interface DiscordWebDeps<View extends DiscordWebView> {
  readonly access: DiscordWebAccess;
  readonly profile: DiscordWebProfile<View>;
  readonly opener: UrlOpener;
  readonly currentHost: () => DiscordWebHost<View> | null;
}

export class DiscordWebController<View extends DiscordWebView> {
  private host: DiscordWebHost<View> | null = null;
  private page: DiscordWebPage<View> | null = null;
  private bounds: DiscordWebBounds = { x: 0, y: 0, width: 0, height: 0 };
  private turn = 0;
  private clearing: Promise<void> = Promise.resolve();

  constructor(private readonly deps: DiscordWebDeps<View>) {}

  async show(request: DiscordWebShowRequest): Promise<DiscordWebStatus> {
    if (!this.deps.access.enabled()) {
      return 'inactive';
    }
    this.turn += 1;
    const { turn } = this;
    this.bounds = request.bounds;
    await this.clearing;
    const host = this.deps.currentHost();
    if (turn !== this.turn || host === null || host.isDestroyed()) {
      return 'inactive';
    }
    const page = this.pageIn(host);
    this.place();
    page.view.setVisible(true);
    const status = await page.open(request.target, request.reload);
    if (status === 'failed' && turn === this.turn) {
      this.hide();
    }
    return status;
  }

  setBounds(bounds: DiscordWebBounds): void {
    this.bounds = bounds;
    this.place();
  }

  hide(): void {
    this.turn += 1;
    if (this.page === null) {
      return;
    }
    const focused = this.page.isFocused();
    this.page.view.setVisible(false);
    this.returnFocus(focused);
  }

  async forget(): Promise<void> {
    if (!this.deps.access.enabled()) {
      throw new ForbiddenError('Discord je vypnutý');
    }
    const cleared = Promise.all([this.clearing, this.release()]).then(() =>
      this.deps.profile.clear(),
    );
    this.clearing = cleared.catch(() => undefined);
    await cleared;
  }

  async release(): Promise<void> {
    this.turn += 1;
    const { page, host } = this;
    if (page === null) {
      return;
    }
    this.page = null;
    const focused = page.isFocused();
    if (host !== null && !host.isDestroyed()) {
      host.contentView.removeChildView(page.view);
      this.returnFocus(focused);
    }
    await page.close();
  }

  private returnFocus(wasFocused: boolean): void {
    if (!wasFocused) {
      return;
    }
    this.host?.webContents.focus();
  }

  private place(): void {
    if (this.page === null || this.host === null) {
      return;
    }
    this.page.view.setBounds(toViewBounds(this.bounds, this.host.webContents.getZoomFactor()));
  }

  private pageIn(host: DiscordWebHost<View>): DiscordWebPage<View> {
    this.watch(host);
    if (this.page !== null) {
      return this.page;
    }
    const view = this.deps.profile.createView();
    const page = new DiscordWebPage(view);
    routeDiscordNavigation(view.webContents, this.deps.opener);
    view.webContents.on('render-process-gone', () => {
      if (this.page !== page) {
        return;
      }
      page.reset();
      this.hide();
    });
    view.webContents.once('destroyed', () => {
      if (this.page !== page) {
        return;
      }
      void this.release();
    });
    host.contentView.addChildView(view);
    this.page = page;
    return page;
  }

  private watch(host: DiscordWebHost<View>): void {
    if (this.host === host) {
      return;
    }
    this.host = host;
    host.on('closed', () => {
      if (this.host !== host) {
        return;
      }
      void this.release();
      this.host = null;
    });
    const hide = () => {
      if (this.host !== host) {
        return;
      }
      this.hide();
    };
    host.webContents.on('did-navigate', hide);
    host.webContents.on('render-process-gone', hide);
  }
}
