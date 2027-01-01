import { useState } from 'react';
import { ActButton } from '../ActButton';
import type { RequestProps } from './request-props';
import { useRequestActions } from './use-request-actions';

export function MultipleChoice({ request, blocked }: RequestProps<'question'>) {
  const actions = useRequestActions(request.id, blocked);
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const { note } = actions;
  const picked = note?.optionIds ?? chosen;
  const toggle = (id: string) => {
    const next = request.options
      .map((option) => option.id)
      .filter((optionId) => (optionId === id) !== picked.includes(optionId));
    setChosen(next);
    if (note !== null) {
      actions.write('answer', next);
    }
  };
  return (
    <>
      <div className="aw-picks" role="group" aria-label="Vyber aj viac možností">
        {request.options.map(({ id, label }) => (
          <label key={id} className="aw-pick">
            <input
              type="checkbox"
              checked={picked.includes(id)}
              disabled={actions.locked}
              onChange={() => {
                toggle(id);
              }}
            />
            {label}
          </label>
        ))}
      </div>
      {request.allowsText && note === null ? (
        <ActButton
          disabled={actions.locked}
          onClick={() => {
            actions.write('answer', picked);
          }}
        >
          {picked.length === 0 ? 'Vlastná odpoveď' : 'Dopísať odpoveď'}
        </ActButton>
      ) : null}
      {note === null ? (
        <ActButton
          variant="primary"
          disabled={actions.locked || picked.length === 0}
          onClick={() => {
            actions.decide({ kind: 'answer', optionIds: [...picked] });
          }}
        >
          Odpovedať
        </ActButton>
      ) : null}
    </>
  );
}
