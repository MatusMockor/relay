import { useId, useState } from 'react';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { visibleChoice } from './visible-command';
import type { RequestProps } from './request-props';
import { useRequestActions } from './use-request-actions';

const ownAnswerLabel = (options: number, joined: number): string => {
  if (options === 0) {
    return 'Odpovedať';
  }
  return joined === 0 ? 'Vlastná odpoveď' : 'Dopísať odpoveď';
};

export function QuestionChoices({ request, blocked }: RequestProps<'question'>) {
  const actions = useRequestActions(request.id, blocked);
  const group = useId();
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const { note, locked } = actions;
  const { options, multiple, allowsText } = request;
  const picked = note?.optionIds ?? chosen;
  const joined = multiple ? picked : [];
  const pick = (id: string) => {
    if (!multiple) {
      setChosen([id]);
      return;
    }
    const next = options
      .map((option) => option.id)
      .filter((optionId) => (optionId === id) !== picked.includes(optionId));
    setChosen(next);
    if (note !== null) {
      actions.write('answer', next);
    }
  };
  return (
    <>
      {options.length === 0 ? null : (
        <div
          className="aw-picks"
          role={multiple ? 'group' : 'radiogroup'}
          aria-label={multiple ? 'Vyber aj viac možností' : 'Vyber jednu možnosť'}
        >
          {options.map(({ id, label }) => (
            <label key={id} className="aw-pick">
              <input
                type={multiple ? 'checkbox' : 'radio'}
                name={group}
                checked={picked.includes(id)}
                disabled={locked || (!multiple && note !== null)}
                onChange={() => {
                  pick(id);
                }}
              />
              {visibleChoice(label)}
            </label>
          ))}
        </div>
      )}
      {allowsText && note === null ? (
        <ActButton
          meaning={meaningOf('write', request)}
          disabled={locked}
          onClick={() => {
            actions.write('answer', joined);
          }}
        >
          {ownAnswerLabel(options.length, joined.length)}
        </ActButton>
      ) : null}
      {options.length > 0 && note === null ? (
        <ActButton
          meaning={meaningOf('answer', request, picked)}
          variant="primary"
          disabled={locked || picked.length === 0}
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
