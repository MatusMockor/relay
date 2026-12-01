import type { MenuCommand } from '@relay/shared/ipc';

export interface WindowCommandDeps {
  readonly showWindow: () => void;
  readonly requestCommand: (command: MenuCommand) => void;
}

export type SendToWindow = (command: MenuCommand) => void;

export const createWindowCommand =
  (deps: WindowCommandDeps): SendToWindow =>
  (command) => {
    deps.showWindow();
    deps.requestCommand(command);
  };
