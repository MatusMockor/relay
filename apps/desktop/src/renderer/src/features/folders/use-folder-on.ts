import { type Folder, sameFolder, sidebarFolderOf } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';

export const useFolderOn = (folder: Folder): boolean =>
  useUiStore((state) => sameFolder(sidebarFolderOf(state.folder), folder));
