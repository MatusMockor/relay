import { Button } from '@relay/ui';
import { useId, useState } from 'react';
import type { ProjectList } from './use-project-list';

export interface AddProjectFormProps {
  readonly projects: ProjectList;
  readonly disabled: boolean;
}

export function AddProjectForm({ projects, disabled }: AddProjectFormProps) {
  const id = useId();
  const [path, setPath] = useState('');
  const isBlank = path.trim() === '';
  return (
    <form
      className="lch-fld lch-add"
      aria-label="Pridať projekt"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isBlank && !disabled) {
          projects.add(path);
        }
      }}
    >
      <label htmlFor={id}>Nový projekt</label>
      <div className="lch-row">
        <input
          id={id}
          className="au-in"
          autoFocus
          autoComplete="off"
          spellCheck={false}
          placeholder="Celá cesta k priečinku na vybranom stroji"
          value={path}
          disabled={disabled}
          onChange={(event) => {
            setPath(event.target.value);
          }}
        />
        <Button type="submit" disabled={disabled || isBlank}>
          {projects.adding ? 'Pridávam…' : 'Pridať'}
        </Button>
        <Button variant="ghost" disabled={disabled} onClick={projects.closeForm}>
          Späť
        </Button>
      </div>
    </form>
  );
}
