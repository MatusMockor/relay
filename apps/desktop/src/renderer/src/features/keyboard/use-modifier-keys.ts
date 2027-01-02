import { useChatConnections } from '@relay/client/react';
import { useSourceVisibility } from '../../data/hooks/use-source-visibility';
import { type RightTab, setUi } from '../../state/ui-store';
import { useSourceConnections } from '../connect/source-connection';
import { openRight, selectFolder, selectScope } from '../mail/navigation';
import { useAccountsModel } from '../mail/use-accounts-model';
import { useNewWorkKey } from '../new-work/use-new-work-key';
import { openSearchPalette } from '../search/search-actions';
import { isSearchShortcut } from '../search/search-shortcut';
import { isTyping, scopeForDigit } from './key-handlers';
import { type Claim, digitOf, type KeyStep } from './key-step';
import { folderForDigit, type SourcesState } from './source-keys';

const TABS: readonly RightTab[] = ['contact', 'ai', 'calendar'];

const useSourcesState = (): SourcesState => ({
  connections: useSourceConnections(),
  hidden: useSourceVisibility().hiddenSources,
  workspaces: useChatConnections().data ?? [],
});

const openTab = (digit: number, claim: Claim): boolean => {
  const tab = TABS[digit - 1];
  if (tab === undefined) {
    return false;
  }
  claim(() => {
    openRight(tab);
  });
  return true;
};

export const useModifierKeys = (): KeyStep => {
  const { accounts } = useAccountsModel();
  const sources = useSourcesState();
  const newWorkKey = useNewWorkKey();

  const openSource = (digit: number, claim: Claim): boolean => {
    const folder = folderForDigit(digit, sources);
    if (folder === null) {
      return false;
    }
    claim(() => {
      selectFolder(folder);
    });
    return true;
  };

  const openAccount = (digit: number, claim: Claim): boolean => {
    const scope = scopeForDigit(
      digit,
      accounts.map(({ id }) => id),
    );
    if (scope === null) {
      return false;
    }
    claim(() => {
      selectScope(scope);
    });
    return true;
  };

  return (event, claim) => {
    const mod = event.metaKey || event.ctrlKey;
    if (mod && event.key.toLowerCase() === 'k') {
      claim(() => {
        setUi({ overlay: { kind: 'palette' } });
      });
      return true;
    }
    if (isSearchShortcut(event)) {
      claim(openSearchPalette);
      return true;
    }
    if (newWorkKey(event, claim)) {
      return true;
    }
    if (mod && event.key === ',') {
      claim(() => {
        setUi({ overlay: { kind: 'settings', section: 'accounts', adding: false } });
      });
      return true;
    }
    if (event.getModifierState('AltGraph')) {
      return false;
    }
    const digit = digitOf(event);
    if (digit === null || event.shiftKey || (!mod && !event.altKey)) {
      return false;
    }
    if (mod && event.altKey) {
      return openSource(digit, claim);
    }
    if (mod) {
      return openAccount(digit, claim);
    }
    return !isTyping(event.target) && openTab(digit, claim);
  };
};
