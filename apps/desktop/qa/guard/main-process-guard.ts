import dns from 'node:dns';
import net from 'node:net';
import tls from 'node:tls';
import { app, Menu, Notification, type PopupOptions, session, shell } from 'electron';
import type { GuardConfig, GuardedGlobal, GuardState } from './guard-contract';

const DISCORD_PARTITION = 'persist:discord-web';
const LOOPBACK: readonly string[] = ['localhost', '127.0.0.1', '::1'];

type LookupCallback = (error: Error | null, address?: unknown, family?: number) => void;

const config = JSON.parse(process.env.RELAY_QA_GUARD ?? '') as GuardConfig;

const state: GuardState = {
  opened: [],
  blocked: [],
  discordRequests: [],
  notices: [],
  discordOnline: true,
  showMenus: false,
  menu: null,
};

(globalThis as GuardedGlobal).relayQa = state;

const routedPort = (host: string): number | null =>
  config.routes.find(({ domain }) => host === domain || host.endsWith(`.${domain}`))?.port ?? null;

const routeTls = (): void => {
  const original = tls.connect.bind(tls) as (...args: unknown[]) => tls.TLSSocket;
  const connect = (...args: unknown[]): net.Socket => {
    const options = args[0] as tls.ConnectionOptions;
    const port = routedPort(options.servername ?? options.host ?? '');
    if (port === null) {
      return original(...args);
    }
    const socket = net.connect({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.emit('secureConnect');
    });
    return Object.assign(socket, { authorized: true, alpnProtocol: false });
  };
  Object.assign(tls, { connect });
};

const blockOutsideHosts = (): void => {
  const original = dns.lookup.bind(dns) as (...args: unknown[]) => void;
  const lookup = (...args: unknown[]): void => {
    const host = String(args[0]).toLowerCase();
    if (LOOPBACK.includes(host)) {
      original(...args);
      return;
    }
    state.blocked.push(host);
    const callback = args.at(-1) as LookupCallback;
    process.nextTick(() => {
      callback(Object.assign(new Error(`QA blocks ${host}`), { code: 'ENOTFOUND' }));
    });
  };
  Object.assign(dns, { lookup });
};

const recordOpenedLinks = (): void => {
  Object.assign(shell, {
    openExternal: (url: string): Promise<void> => {
      state.opened.push(url);
      return Promise.resolve();
    },
  });
};

const superviseMenus = (): void => {
  const original = Object.getOwnPropertyDescriptor(Menu.prototype, 'popup')?.value as (
    this: Menu,
    options?: PopupOptions,
  ) => void;
  Object.assign(Menu.prototype, {
    popup(this: Menu, options: PopupOptions = {}) {
      const close = (): void => {
        state.menu = null;
        options.callback?.();
      };
      state.menu = {
        labels: this.items.map(({ label }) => label),
        choose: (label) => {
          const item = this.items.find((candidate) => candidate.label === label);
          if (item === undefined) {
            return false;
          }
          (item.click as () => void)();
          close();
          return true;
        },
        dismiss: () => {
          this.closePopup();
          close();
        },
      };
      if (state.showMenus) {
        original.call(this, { ...options, callback: () => undefined });
      }
    },
  });
};

const recordNotices = (): void => {
  Object.assign(Notification, { isSupported: () => true });
  Object.assign(Notification.prototype, {
    show(this: Notification) {
      state.notices.push({
        title: this.title,
        body: this.body,
        click: () => {
          this.emit('click');
        },
      });
    },
  });
};

const serveDiscord = (): void => {
  session.fromPartition(DISCORD_PARTITION).protocol.handle('https', (request) => {
    state.discordRequests.push(request.url);
    if (!state.discordOnline || new URL(request.url).hostname !== 'discord.com') {
      return Response.error();
    }
    return new Response(config.discordPage, {
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
  });
};

routeTls();
blockOutsideHosts();
recordOpenedLinks();
superviseMenus();
recordNotices();
void app.whenReady().then(serveDiscord);
