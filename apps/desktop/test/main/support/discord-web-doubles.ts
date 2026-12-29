import type { UrlOpener } from '@relay/local-runtime';
import type { DiscordWebBounds } from '@relay/shared/ipc';
import type { DiscordNavigation } from '../../../src/main/discord-web/discord-web-navigation';
import type {
  DiscordWebAccess,
  DiscordWebContents,
  DiscordWebHost,
  DiscordWebProfile,
  DiscordWebView,
} from '../../../src/main/discord-web/discord-web-ports';

export class RecordingBrowser implements UrlOpener {
  readonly opened: string[] = [];

  open(url: string): Promise<void> {
    this.opened.push(url);
    return Promise.resolve();
  }
}

export class FakeDiscordContents implements DiscordWebContents {
  readonly loads: string[] = [];
  focused = false;
  nextLoad: () => Promise<void> = () => Promise.resolve();
  private destroyed = false;
  private readonly listeners = new Map<string, ((navigation: DiscordNavigation) => void)[]>();
  private openHandler: (details: { readonly url: string }) => { action: 'deny' } = () => ({
    action: 'deny',
  });

  loadURL(url: string): Promise<void> {
    this.loads.push(url);
    return this.nextLoad();
  }

  isFocused(): boolean {
    return this.focused;
  }

  isDestroyed(): boolean {
    return this.destroyed;
  }

  close(): void {
    this.destroyed = true;
    this.emit('destroyed');
  }

  setWindowOpenHandler(handler: (details: { readonly url: string }) => { action: 'deny' }): void {
    this.openHandler = handler;
  }

  on(event: string, listener: (navigation: DiscordNavigation) => void): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  }

  once(event: string, listener: () => void): this {
    return this.on(event, listener);
  }

  emit(event: string, navigation: Partial<DiscordNavigation> = {}): void {
    this.listeners.get(event)?.forEach((listener) => {
      listener({ url: '', isMainFrame: true, preventDefault: () => undefined, ...navigation });
    });
  }

  windowOpen(url: string): string {
    return this.openHandler({ url }).action;
  }

  navigate(event: 'will-navigate' | 'will-redirect', url: string, isMainFrame = true): boolean {
    let prevented = false;
    this.emit(event, {
      url,
      isMainFrame,
      preventDefault: () => {
        prevented = true;
      },
    });
    return prevented;
  }
}

export class FakeDiscordView implements DiscordWebView {
  readonly webContents = new FakeDiscordContents();
  bounds: DiscordWebBounds | null = null;
  visible = true;

  setBounds(bounds: DiscordWebBounds): void {
    this.bounds = bounds;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
  }
}

export class FakeDiscordHost implements DiscordWebHost<FakeDiscordView> {
  readonly children: FakeDiscordView[] = [];
  zoom = 1;
  focusCalls = 0;
  private destroyed = false;
  private readonly listeners = new Map<string, (() => void)[]>();
  readonly contentView = {
    addChildView: (view: FakeDiscordView) => {
      this.children.push(view);
    },
    removeChildView: (view: FakeDiscordView) => {
      this.children.splice(this.children.indexOf(view), 1);
    },
  };
  readonly webContents = {
    getZoomFactor: () => this.zoom,
    focus: () => {
      this.focusCalls += 1;
    },
    on: (event: string, listener: () => void) => {
      this.listen(`page:${event}`, listener);
    },
  };

  isDestroyed(): boolean {
    return this.destroyed;
  }

  on(event: string, listener: () => void): this {
    this.listen(event, listener);
    return this;
  }

  emit(event: string): void {
    this.listeners.get(event)?.forEach((listener) => {
      listener();
    });
  }

  close(): void {
    this.destroyed = true;
    this.emit('closed');
  }

  private listen(event: string, listener: () => void): void {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
  }
}

export class FakeDiscordProfile implements DiscordWebProfile<FakeDiscordView> {
  readonly views: FakeDiscordView[] = [];
  readonly openViewsAtClear: number[] = [];
  nextClear: () => Promise<void> = () => Promise.resolve();

  createView(): FakeDiscordView {
    const view = new FakeDiscordView();
    this.views.push(view);
    return view;
  }

  clear(): Promise<void> {
    this.openViewsAtClear.push(this.views.filter((view) => !view.webContents.isDestroyed()).length);
    return this.nextClear();
  }
}

export class SwitchableAccess implements DiscordWebAccess {
  on = true;
  notifications = false;

  enabled(): boolean {
    return this.on;
  }

  notificationsEnabled(): boolean {
    return this.on && this.notifications;
  }
}
