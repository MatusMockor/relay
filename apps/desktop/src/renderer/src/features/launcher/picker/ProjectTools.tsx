import { Button } from '@relay/ui';
import { AddProjectForm } from './AddProjectForm';
import type { Picker } from './use-picker';

export interface ProjectToolsProps {
  readonly picker: Picker;
  readonly disabled: boolean;
}

export function ProjectTools({ picker, disabled }: ProjectToolsProps) {
  const { catalog, projects } = picker;
  if (catalog === null || catalog.projects === null) {
    return null;
  }
  const { notice, problem } = projects;
  return (
    <>
      {projects.formOpen ? (
        <AddProjectForm projects={projects} disabled={disabled} />
      ) : (
        <div className="lch-sub">
          {catalog.canAddProjects ? (
            <Button variant="ghost" disabled={disabled} onClick={projects.openForm}>
              Pridať projekt…
            </Button>
          ) : (
            <p>Nový priečinok pridaj ako projekt v T3 Code.</p>
          )}
          <Button variant="ghost" disabled={disabled} onClick={projects.refresh}>
            {projects.refreshing ? 'Obnovujem…' : 'Obnoviť projekty'}
          </Button>
        </div>
      )}
      {problem === null ? null : (
        <p className="lch-sub bad" role="alert">
          {problem}
        </p>
      )}
      {notice === null ? null : (
        <p className="lch-sub" role="status">
          {notice}
        </p>
      )}
    </>
  );
}
