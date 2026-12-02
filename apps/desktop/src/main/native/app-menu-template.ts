import type { MenuItemConstructorOptions } from 'electron';

export interface AppMenuOptions {
  readonly platform: NodeJS.Platform;
  readonly appName: string;
  readonly isDevelopment: boolean;
  readonly onCompose: () => void;
  readonly onCheckForUpdates: () => void;
  readonly onSyncMail: () => void;
}

export const COMPOSE_ID = 'compose';
export const CHECK_FOR_UPDATES_ID = 'check-for-updates';
export const SYNC_MAIL_ID = 'sync-mail';

const composeItem = (onCompose: () => void): MenuItemConstructorOptions => ({
  id: COMPOSE_ID,
  label: 'Nová správa',
  accelerator: 'CmdOrCtrl+N',
  click: () => {
    onCompose();
  },
});

const checkForUpdatesItem = (onCheck: () => void): MenuItemConstructorOptions => ({
  id: CHECK_FOR_UPDATES_ID,
  label: 'Skontrolovať aktualizácie…',
  click: () => {
    onCheck();
  },
});

const editMenu = (platform: NodeJS.Platform): MenuItemConstructorOptions => ({
  label: 'Upraviť',
  submenu: [
    { role: 'undo', label: 'Späť' },
    { role: 'redo', label: 'Znova' },
    { type: 'separator' },
    { role: 'cut', label: 'Vystrihnúť' },
    { role: 'copy', label: 'Kopírovať' },
    { role: 'paste', label: 'Prilepiť' },
    ...(platform === 'darwin'
      ? [{ role: 'pasteAndMatchStyle', label: 'Prilepiť bez formátovania' } as const]
      : []),
    { role: 'delete', label: 'Odstrániť' },
    { role: 'selectAll', label: 'Vybrať všetko' },
  ],
});

const viewMenu = (options: AppMenuOptions): MenuItemConstructorOptions => ({
  label: 'Zobraziť',
  submenu: [
    {
      id: SYNC_MAIL_ID,
      label: 'Synchronizovať poštu',
      accelerator: 'CmdOrCtrl+R',
      click: () => {
        options.onSyncMail();
      },
    },
    { type: 'separator' },
    ...(options.isDevelopment
      ? ([
          { role: 'reload', label: 'Obnoviť okno', accelerator: 'CmdOrCtrl+Shift+R' },
          { role: 'toggleDevTools', label: 'Vývojárske nástroje' },
          { type: 'separator' },
        ] as const)
      : []),
    { role: 'resetZoom', label: 'Skutočná veľkosť', accelerator: 'CmdOrCtrl+Shift+0' },
    { role: 'zoomIn', label: 'Priblížiť' },
    { role: 'zoomOut', label: 'Oddialiť' },
    { type: 'separator' },
    { role: 'togglefullscreen', label: 'Celá obrazovka' },
  ],
});

const macAppMenu = (appName: string, onCheck: () => void): MenuItemConstructorOptions => ({
  label: appName,
  submenu: [
    { role: 'about', label: `O aplikácii ${appName}` },
    checkForUpdatesItem(onCheck),
    { type: 'separator' },
    { role: 'services', label: 'Služby' },
    { type: 'separator' },
    { role: 'hide', label: `Skryť ${appName}` },
    { role: 'hideOthers', label: 'Skryť ostatné' },
    { role: 'unhide', label: 'Zobraziť všetko' },
    { type: 'separator' },
    { role: 'quit', label: `Ukončiť ${appName}` },
  ],
});

const windowMenu = (platform: NodeJS.Platform): MenuItemConstructorOptions => ({
  role: 'window',
  label: 'Okno',
  submenu: [
    { role: 'minimize', label: 'Minimalizovať' },
    { role: 'zoom', label: 'Zväčšiť' },
    ...(platform === 'darwin'
      ? ([{ type: 'separator' }, { role: 'front', label: 'Všetko dopredu' }] as const)
      : ([{ role: 'close', label: 'Zavrieť' }] as const)),
  ],
});

export const buildAppMenuTemplate = (options: AppMenuOptions): MenuItemConstructorOptions[] => {
  const common = [editMenu(options.platform), viewMenu(options), windowMenu(options.platform)];
  if (options.platform === 'darwin') {
    return [
      macAppMenu(options.appName, options.onCheckForUpdates),
      {
        label: 'Súbor',
        submenu: [
          composeItem(options.onCompose),
          { type: 'separator' },
          { role: 'close', label: 'Zavrieť okno' },
        ],
      },
      ...common,
    ];
  }
  return [
    {
      label: 'Súbor',
      submenu: [
        composeItem(options.onCompose),
        { type: 'separator' },
        checkForUpdatesItem(options.onCheckForUpdates),
        { type: 'separator' },
        { role: 'quit', label: 'Ukončiť' },
      ],
    },
    ...common,
  ];
};
