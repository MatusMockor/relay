import { visibleChoice } from '../requests/visible-command';

export function ChosenAnswers({ labels }: { readonly labels: readonly string[] }) {
  return labels.length === 0 ? null : (
    <div className="aw-note" role="status">
      <span>{`Vybrané: ${labels.map((label) => `„${visibleChoice(label)}“`).join(', ')}`}</span>
    </div>
  );
}
