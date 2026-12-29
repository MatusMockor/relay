import { setUi } from '../../state/ui-store';

export const openAgentSettings = (): void => {
  setUi({ overlay: { kind: 'settings', section: 'agents', adding: false } });
};
