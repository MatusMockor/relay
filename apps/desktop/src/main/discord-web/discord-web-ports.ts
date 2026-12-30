import type { DiscordWebBounds } from '@relay/shared/ipc';
import type { DiscordNavigationContents } from './discord-web-navigation';

export interface DiscordWebContents extends DiscordNavigationContents {
  loadURL(url: string): Promise<void>;
  isFocused(): boolean;
  isDestroyed(): boolean;
  close(): void;
  on(event: 'render-process-gone', listener: () => void): unknown;
  on(...args: Parameters<DiscordNavigationContents['on']>): unknown;
  once(event: 'destroyed', listener: () => void): unknown;
}

export interface DiscordWebView {
  readonly webContents: DiscordWebContents;
  setBounds(bounds: DiscordWebBounds): void;
  setVisible(visible: boolean): void;
}

export interface DiscordWebHost<View extends DiscordWebView> {
  isDestroyed(): boolean;
  on(event: 'closed', listener: () => void): unknown;
  readonly contentView: {
    addChildView(view: View): void;
    removeChildView(view: View): void;
  };
  readonly webContents: {
    getZoomFactor(): number;
    focus(): void;
    on(event: 'did-navigate' | 'render-process-gone', listener: () => void): unknown;
  };
}

export interface DiscordWebProfile<View extends DiscordWebView> {
  createView(): View;
  clear(): Promise<void>;
}

export interface DiscordWebAccess {
  enabled(): boolean;
  notificationsEnabled(): boolean;
}
