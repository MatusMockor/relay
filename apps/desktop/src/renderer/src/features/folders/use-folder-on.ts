import { type Folder, sameFolder } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';

export const useFolderOn = (folder: Folder): boolean =>
  useUiStore((state) => sameFolder(state.folder, folder));
